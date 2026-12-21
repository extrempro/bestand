import { mayInArea } from '#lib/server/auth/access.ts';
import { error, fail } from '@sveltejs/kit';
import { validLookup } from '#lib/lager.ts';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { myLists } from '#lib/server/merklisten.ts';
import { listPlaces } from '#lib/server/einstellungen.ts';
import { getCarrier, lookup, removeCarrier, setReady, storeCarrier } from '#lib/server/lager.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, params }) => {
	await parent();
	// Gäste sehen nur Einzelteile (seit 0.66.0)
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	const c = await getCarrier(locals.principal!.personId, area.id, params.id);
	if (!c) error(404, 'Nicht gefunden.');
	const [orte, merklisten] = await Promise.all([
		listPlaces(locals.principal!.personId, area.id),
		mayInArea(locals.principal, area.id, 'merken')
			? myLists(locals.principal!.personId, area.id)
			: []
	]);
	return {
		orte,
		merklisten,
		traeger: c.carrier,
		// höchstens 200 anzeigen, die 201. zeigt nur, dass es mehr gibt
		darauf: c.darauf.slice(0, 200),
		mehrDarauf: c.darauf.length > 200,
		moves: c.moves.map((m) => ({ ...m, at: m.at.toISOString() })),
		// getCarrier lädt die letzten 50 Bewegungen
		movesGekuerzt: c.moves.length >= 50
	};
};

export const actions: Actions = {
	einlagern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!(await getCarrier(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const platz = formText(form, 'fach', 40).trim();
		const bestaetigt = formText(form, 'bestaetigt', 1) === '1';
		if (!validLookup(platz))
			return fail(400, { fach: platz, fehler: 'Bitte die Bezeichnung des Fachs.' });
		const hits = (await lookup(who.personId, area.id, platz)).filter((h) => h.kind === 'slot');
		if (hits.length === 0)
			return fail(404, { fach: platz, fehler: `Kein Fach „${platz}“ in diesem Bereich.` });
		if (hits.length > 1)
			return fail(409, {
				fach: platz,
				fehler: `Mehrere Fächer passen: ${hits.map((h) => `${h.label} (${h.info})`).join(', ')}. Bitte im Fach selbst einlagern.`
			});
		const r = await storeCarrier(who, area.id, {
			carrierId: params.id,
			slotId: hits[0].id,
			confirm: bestaetigt
		});
		if (r.ok) return { meldung: `Eingelagert: ${r.label}.` };
		if (r.reason === 'confirm') return fail(409, { fach: platz, rueckfrage: r.message });
		return fail(400, { fach: platz, fehler: r.message });
	},
	auslagern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!(await getCarrier(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const r = await removeCarrier(who, area.id, params.id, formText(form, 'ort', 40) || null);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Ausgelagert.' };
	},
	bereit: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!(await getCarrier(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const ok = await setReady(who, area.id, params.id, formText(form, 'wert', 1) === '1');
		if (!ok)
			return fail(400, {
				fehler: `Nur ${(await begriffeFuerBereich(area.id)).traeger.mehr} außerhalb des Lagers lassen sich als bereit markieren.`
			});
		return { meldung: 'Gespeichert.' };
	}
};
