import { featuresOf } from '#lib/bereich.ts';
import { error, fail } from '@sveltejs/kit';
import { SLOT_KINDS, type SlotKind } from '#lib/lager.ts';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import {
	getSlot,
	getStorage,
	isUuid,
	slotContents,
	listCarrierTypes,
	updateSlots,
	type SlotChange
} from '#lib/server/lager.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, params, url }) => {
	await parent();
	// Gäste sehen nur Einzelteile (seit 0.66.0)
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	const personId = locals.principal!.personId;
	const storage = await getStorage(personId, area.id, params.id);
	if (!storage) error(404, 'Nicht gefunden.');
	const mitTraegern = featuresOf(area.profiles).carriers;
	const types = mitTraegern ? await listCarrierTypes(personId, area.id) : [];
	return {
		storage,
		types: types.map((t) => ({ id: t.id, name: t.name })),
		auswahl: await auswahl(personId, area.id, storage, url.searchParams.get('fach'), mitTraegern)
	};
};

/** Gewähltes Fach (?fach=) für die Seitenleiste; nur Fächer dieses Lagerorts. */
async function auswahl(
	personId: string,
	areaId: string,
	storage: NonNullable<Awaited<ReturnType<typeof getStorage>>>,
	fachId: string | null,
	mitTraegern: boolean
) {
	if (!fachId || !isUuid(fachId) || !storage.slots.some((s) => s.id === fachId)) return null;
	const slot = await getSlot(personId, areaId, fachId);
	if (!slot) return null;
	const inSlot = mitTraegern ? slot.inSlot : [];
	const inhalt = await slotContents(
		personId,
		areaId,
		fachId,
		inSlot.map((c) => c.id)
	);
	return {
		id: fachId,
		// je Träger die letzte Einlagerung in dieses Fach (unter den letzten Bewegungen)
		traeger: inSlot.map((c) => ({
			...c,
			teile: inhalt.jeTraeger[c.id] ?? 0,
			liste: inhalt.listen[c.id] ?? [],
			eingelagert:
				slot.moves.find((m) => m.toSlotId === fachId && m.code === c.code)?.at.toISOString() ?? null
		})),
		teile: inhalt.teile,
		lose: inhalt.listen.lose ?? [],
		mengen: inhalt.mengen,
		moves: slot.moves.slice(0, 3).map((m) => ({
			at: m.at.toISOString(),
			code: m.code,
			rein: m.toSlotId === fachId,
			note: m.note,
			person: m.person
		}))
	};
}

export const actions: Actions = {
	/** Mehrfachauswahl: Fächer nach Reihe/Ebene bzw. einzeln, dann Art, Fassung, Typen, Sperre */
	aendern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const storage = await getStorage(who.personId, area.id, params.id);
		if (!storage) error(404, 'Nicht gefunden.');
		const form = await readForm(request);

		let ids: string[];
		if (storage.parent.kind === 'block') {
			const von = formInt(form, 'reihe_von');
			const bis = formInt(form, 'reihe_bis');
			const ebenen = form
				.getAll('ebene')
				.map((v) => Number(v))
				.filter(Number.isInteger);
			if (!Number.isInteger(von) || !Number.isInteger(bis) || von > bis || !ebenen.length) {
				return fail(400, { fehler: 'Bitte Reihen (von–bis) und mindestens eine Ebene wählen.' });
			}
			ids = storage.slots
				.filter((s) => s.row! >= von && s.row! <= bis && ebenen.includes(s.level!))
				.map((s) => s.id);
		} else {
			const gewaehlt = new Set(form.getAll('fach').map(String).filter(isUuid));
			ids = storage.slots.filter((s) => gewaehlt.has(s.id)).map((s) => s.id);
		}

		const change: SlotChange = {};
		const art = formText(form, 'art', 20);
		if (art) {
			if (!SLOT_KINDS.includes(art as SlotKind)) return fail(400, { fehler: 'Ungültige Art.' });
			change.slotKind = art as SlotKind;
		}
		const fassung = formText(form, 'fassung', 2);
		if (fassung) change.capacityHalves = formInt(form, 'fassung');
		const typen = formText(form, 'typen_modus', 10);
		if (typen === 'alle') change.allowedTypeIds = [];
		if (typen === 'auswahl') {
			change.allowedTypeIds = form.getAll('typ').map(String).filter(isUuid);
			if (!change.allowedTypeIds.length)
				return fail(400, { fehler: 'Bitte mindestens einen Typ wählen.' });
		}
		const sperre = formText(form, 'aktiv', 10);
		if (sperre === 'ja') change.active = true;
		if (sperre === 'nein') change.active = false;
		if (!Object.keys(change).length)
			return fail(400, { fehler: 'Bitte mindestens eine Änderung wählen.' });

		const r = await updateSlots(who, area.id, ids, change);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: `${r.count} ${r.count === 1 ? 'Fach' : 'Fächer'} geändert.` };
	}
};
