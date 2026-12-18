import { fail } from '@sveltejs/kit';
import { validLookup } from '#lib/lager.ts';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import {
	carrierStats,
	createCarrierSeries,
	createCarrierType,
	listCarriers
} from '#lib/server/lager.ts';
import { anzahl } from '#lib/begriffe.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, url }) => {
	const { area } = await parent();
	const personId = locals.principal!.personId;
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
	const wo = url.searchParams.get('wo');
	// Ort außerhalb (aus der Lager-Übersicht); ohneort=1 = ohne Ortsangabe
	const ohneOrt = url.searchParams.get('ohneort') === '1';
	const ort = ohneOrt ? '' : (url.searchParams.get('ort') ?? '').trim().slice(0, 80);
	const ortFilter = ohneOrt || !!ort;
	const where = wo === 'lager' ? 'store' : wo === 'aussen' ? 'outside' : 'all';
	const gueltig = !q || validLookup(q);
	const [types, liste] = await Promise.all([
		carrierStats(personId, area.id),
		gueltig
			? listCarriers(personId, area.id, {
					q: q || undefined,
					where: ortFilter ? 'outside' : where,
					ort: ohneOrt ? null : ort || undefined
				})
			: Promise.resolve([])
	]);
	return { q, wo: ortFilter ? 'aussen' : (wo ?? ''), ort, ohneOrt, gueltig, types, liste };
};

export const actions: Actions = {
	typ: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const last = formText(form, 'last', 7).trim();
		const r = await createCarrierType(who, area.id, {
			name: formText(form, 'name', 40),
			sizeHalves: formInt(form, 'groesse'),
			outerDims: formText(form, 'aussen', 60),
			innerDims: formText(form, 'innen', 60),
			maxLoadKg: last ? formInt(form, 'last') : null
		});
		if (!r.ok) return fail(400, { typFehler: r.errors });
		return { meldung: 'Typ angelegt.' };
	},
	serie: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const r = await createCarrierSeries(who, area.id, {
			typeId: formText(form, 'typ', 40),
			prefix: formText(form, 'vorsilbe', 5),
			from: formInt(form, 'von'),
			to: formInt(form, 'bis'),
			digits: formInt(form, 'stellen')
		});
		if (!r.ok) return fail(400, { serieFehler: r.errors });
		return {
			meldung: `${anzahl(r.count, (await begriffeFuerBereich(area.id)).traeger)} angelegt.`
		};
	}
};
