import { error, fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { searchKey, validLookup } from '#lib/lager.ts';
import { removeCarrier, storeCarrier } from '#lib/server/lager.ts';
import { identify } from '#lib/server/scan/scannen.ts';
import { atGoal, carrierPlace, finishOrder, getOrder } from '#lib/server/stapler.ts';
import { neu } from '#lib/begriffe.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';

/** Ein Stapler-Auftrag im Scan-Ablauf (Spec Kap. 6.4): nur Rolle „Transport“. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'transport');
	const o = await getOrder(who.personId, area.id, params.auftrag);
	if (!o) error(404, 'Nicht gefunden.');
	return { auftrag: o };
};

/** Gescannter Code muss genau der Träger des Auftrags sein. */
function sameCarrier(code: string, expected: string): boolean {
	return validLookup(code) && searchKey(code) === searchKey(expected);
}

async function context(locals: App.Locals, slug: string, auftrag: string, ip: string) {
	const { area, who } = await areaFor(locals, slug, 'transport', ip);
	const o = await getOrder(who.personId, area.id, auftrag);
	if (!o) error(404, 'Nicht gefunden.');
	return { area, who, o };
}

/** „Falscher Träger“ mit dem Begriff des Bereichs */
const falsch = async (areaId: string) => neu((await begriffeFuerBereich(areaId)).traeger, 'Falsch');

export const actions: Actions = {
	/** Träger prüfen (falscher Träger wird abgewiesen) */
	traeger: async ({ request, locals, params, getClientAddress }) => {
		const { area, o } = await context(locals, params.slug, params.auftrag, getClientAddress());
		const code = formText(await readForm(request), 'code', 40);
		if (!sameCarrier(code, o.code))
			return fail(400, {
				message: `${await falsch(area.id)}: ${code.slice(0, 20) || '–'}. Erwartet ${o.code}.`
			});
		return { ok: true, message: `${o.code} erkannt.` };
	},
	/** Aus dem Regal holen: auslagern zum Ziel des Transports */
	holen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who, o } = await context(locals, params.slug, params.auftrag, getClientAddress());
		if (o.kind !== 'holen') error(404, 'Nicht gefunden.');
		const code = formText(await readForm(request), 'code', 40);
		if (!sameCarrier(code, o.code))
			return fail(400, { message: `${await falsch(area.id)}. Erwartet ${o.code}.` });
		const now = await carrierPlace(who.personId, area.id, o.carrierId);
		if (!now) error(404, 'Nicht gefunden.');
		if (!atGoal(o, now)) {
			const r = await removeCarrier(who, area.id, o.carrierId, o.targetPlaceId);
			if (!r.ok) return fail(400, { message: Object.values(r.errors).join(' ') });
		}
		const f = await finishOrder(who, area, o.lineId);
		if (!f.ok) return fail(400, { message: f.message });
		return {
			done: true,
			transportDone: f.transportDone,
			message: `${o.code} ausgelagert → ${o.to}.`
		};
	},
	/** Ins Regal bringen: Fach scannen, einlagern (Rückfrage bei Überbelegung) */
	bringen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who, o } = await context(locals, params.slug, params.auftrag, getClientAddress());
		if (o.kind !== 'bringen') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		if (!sameCarrier(formText(f, 'code', 40), o.code))
			return fail(400, { message: `${await falsch(area.id)}. Erwartet ${o.code}.` });
		const hit = await identify(who.personId, area.id, formText(f, 'fach', 40));
		if (!hit || hit.kind !== 'slot')
			return fail(400, { message: 'Das ist kein Fach. Bitte das Fach scannen.' });
		const now = await carrierPlace(who.personId, area.id, o.carrierId);
		if (!now) error(404, 'Nicht gefunden.');
		// Steht der Träger schon in diesem Fach, ist er am Ziel: nur abschließen
		let label = `${o.code} → ${hit.label}`;
		if (now.slotId !== hit.id) {
			const r = await storeCarrier(who, area.id, {
				carrierId: o.carrierId,
				slotId: hit.id,
				confirm: formText(f, 'bestaetigt', 1) === '1'
			});
			if (!r.ok)
				return fail(r.reason === 'confirm' ? 409 : 400, {
					message: r.message,
					confirm: r.reason === 'confirm'
				});
			label = r.label;
		}
		const d = await finishOrder(who, area, o.lineId);
		if (!d.ok) return fail(400, { message: d.message });
		return {
			done: true,
			transportDone: d.transportDone,
			message: `Eingelagert: ${label}.`
		};
	}
};
