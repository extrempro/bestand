import { fail, redirect } from '@sveltejs/kit';
import {
	checkScheme,
	SLOT_KINDS,
	type NumberScheme,
	type SchemePart,
	type SchemeStep,
	type SlotKind
} from '#lib/lager.ts';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import { createBlock, createSurface, previewLabels } from '#lib/server/lager.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	await areaFor(locals, params.slug, 'einrichten');
	return {};
};

const PARTS: SchemePart[] = ['row', 'level', 'place'];

/** Schema aus dem Formular: Reihenfolge 1–3 je Baustein (leer = weglassen), Stil, Stellen. */
function schemeFromForm(form: FormData): NumberScheme {
	const steps: (SchemeStep & { pos: number })[] = [];
	for (const part of PARTS) {
		const pos = formInt(form, `pos_${part}`);
		if (!Number.isInteger(pos) || pos < 1) continue;
		steps.push({
			part,
			pos,
			style: formText(form, `stil_${part}`, 10) === 'letter' ? 'letter' : 'number',
			digits: Math.max(1, Math.min(3, formInt(form, `stellen_${part}`) || 1))
		});
	}
	steps.sort((a, b) => a.pos - b.pos);
	const sep = formText(form, 'trenner', 6);
	return {
		rows: formInt(form, 'reihen'),
		levels: formInt(form, 'ebenen'),
		places: formInt(form, 'plaetze'),
		steps: steps.map(({ part, style, digits }) => ({ part, style, digits })),
		separator: sep === 'leer' ? ' ' : sep === 'strich' ? '-' : '',
		prefix: formText(form, 'vorsilbe', 4).trim(),
		levelFromBottom: formText(form, 'ebene_oben', 1) !== '1'
	};
}

function blockValues(form: FormData) {
	return Object.fromEntries(
		[...form.entries()]
			.filter(([, v]) => typeof v === 'string')
			.map(([k, v]) => [k, String(v).slice(0, 60)])
	);
}

export const actions: Actions = {
	vorschau: async ({ request, locals, params }) => {
		await areaFor(locals, params.slug, 'einrichten');
		const form = await readForm(request);
		const scheme = schemeFromForm(form);
		const problems = checkScheme(scheme);
		if (problems.length)
			return fail(400, { block: blockValues(form), schemaFehler: problems.join(' ') });
		return {
			block: blockValues(form),
			vorschau: previewLabels(scheme),
			anzahl: scheme.rows * scheme.levels * scheme.places
		};
	},
	block: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const art = formText(form, 'art', 20) as SlotKind;
		const unten = formText(form, 'art_unten', 20);
		const r = await createBlock(who, area.id, {
			label: formText(form, 'name', 40),
			site: formText(form, 'ort', 40),
			scheme: schemeFromForm(form),
			capacityHalves: formInt(form, 'fassung'),
			slotKind: art,
			bottomKind: unten && SLOT_KINDS.includes(unten as SlotKind) ? (unten as SlotKind) : null
		});
		if (!r.ok) return fail(400, { block: blockValues(form), fehler: r.errors });
		redirect(303, `/bereich/${area.slug}/lager/${r.id}`);
	},
	flaeche: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const felder = formText(form, 'felder', 6000).split(/\r?\n/);
		const r = await createSurface(who, area.id, {
			label: formText(form, 'name', 40),
			site: formText(form, 'ort', 40),
			fields: felder,
			capacityHalves: formInt(form, 'fassung'),
			slotKind: formText(form, 'art', 20) as SlotKind
		});
		if (!r.ok) {
			return fail(400, {
				flaeche: {
					name: formText(form, 'name', 40),
					ort: formText(form, 'ort', 40),
					felder: felder.join('\n')
				},
				fehlerFlaeche: r.errors
			});
		}
		redirect(303, `/bereich/${area.slug}/lager/${r.id}`);
	}
};
