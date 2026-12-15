import { featuresOf } from '#lib/bereich.ts';
import { error, fail } from '@sveltejs/kit';
import { SLOT_KINDS, type SlotKind } from '#lib/lager.ts';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import {
	getStorage,
	isUuid,
	listCarrierTypes,
	updateSlots,
	type SlotChange
} from '#lib/server/lager.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, params }) => {
	const { area } = await parent();
	const personId = locals.principal!.personId;
	const storage = await getStorage(personId, area.id, params.id);
	if (!storage) error(404, 'Nicht gefunden.');
	const types = featuresOf(area.profiles).carriers ? await listCarrierTypes(personId, area.id) : [];
	return { storage, types: types.map((t) => ({ id: t.id, name: t.name })) };
};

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
				return fail(400, { fehler: 'Bitte mindestens einen Trägertyp wählen.' });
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
