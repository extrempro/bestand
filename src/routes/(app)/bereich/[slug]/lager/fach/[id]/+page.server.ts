import { error, fail } from '@sveltejs/kit';
import { featuresOf } from '#lib/bereich.ts';
import { SLOT_KINDS, validLookup, type SlotKind } from '#lib/lager.ts';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import { listPlaces } from '#lib/server/einstellungen.ts';
import {
	getSlot,
	isUuid,
	itemsInSlot,
	slotContents,
	removeCarrier,
	renameField,
	storeCarrier,
	updateSlots
} from '#lib/server/lager.ts';
import { dies } from '#lib/begriffe.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, params }) => {
	await parent();
	// Gäste sehen nur Einzelteile (seit 0.66.0)
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	const slot = await getSlot(locals.principal!.personId, area.id, params.id);
	if (!slot) error(404, 'Nicht gefunden.');
	const personId = locals.principal!.personId;
	const mitTraegern = featuresOf(area.profiles).carriers;
	const inSlot = mitTraegern ? slot.inSlot : [];
	const [orte, inhalt, lose] = await Promise.all([
		listPlaces(personId, area.id),
		slotContents(
			personId,
			area.id,
			slot.slot.id,
			inSlot.map((c) => c.id)
		),
		itemsInSlot(personId, area.id, slot.slot.id)
	]);
	return {
		orte,
		fach: {
			id: slot.slot.id,
			label: slot.slot.label,
			kind: slot.slot.slotKind as SlotKind,
			capacity: slot.slot.capacityHalves!,
			active: slot.slot.active
		},
		parent: slot.parent,
		inSlot: inSlot.map((c) => ({
			...c,
			teile: inhalt.jeTraeger[c.id] ?? 0,
			eingelagert:
				slot.moves
					.find((m) => m.toSlotId === slot.slot.id && m.carrierId === c.id)
					?.at.toISOString() ?? null
		})),
		lose,
		loseMehr: inhalt.teile > 50 ? inhalt.teile - 50 : 0,
		mengen: inhalt.mengen,
		allowed: slot.allowed,
		types: slot.types,
		aliases: slot.aliases.map((a) => ({ label: a.label, validUntil: a.validUntil.toISOString() })),
		moves: slot.moves.map((m) => ({ ...m, at: m.at.toISOString() })),
		// getSlot lädt die letzten 30 Bewegungen
		movesGekuerzt: slot.moves.length >= 30
	};
};

export const actions: Actions = {
	einlagern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!featuresOf(area.profiles).carriers) error(404, 'Nicht gefunden.');
		if (!(await getSlot(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const code = formText(form, 'traeger', 40).trim();
		if (!validLookup(code))
			return fail(400, {
				traeger: code,
				fehler: `Bitte die Kennung (${(await begriffeFuerBereich(area.id)).traeger.ein}) eingeben: Buchstaben, Ziffern, Bindestrich.`
			});
		const r = await storeCarrier(who, area.id, {
			carrierCode: code,
			slotId: params.id,
			confirm: formText(form, 'bestaetigt', 1) === '1'
		});
		if (r.ok) return { meldung: `Eingelagert: ${r.label}.` };
		if (r.reason === 'confirm') return fail(409, { traeger: code, rueckfrage: r.message });
		return fail(400, { traeger: code, fehler: r.message });
	},
	auslagern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!featuresOf(area.profiles).carriers) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const id = formText(form, 'id', 40);
		const slot = await getSlot(who.personId, area.id, params.id);
		if (!slot || !isUuid(id) || !slot.inSlot.some((c) => c.id === id))
			return fail(404, {
				fehler: `${dies((await begriffeFuerBereich(area.id)).traeger)} steht nicht in diesem Fach.`
			});
		const r = await removeCarrier(who, area.id, id, formText(form, 'ort', 40) || null);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Ausgelagert.' };
	},
	bearbeiten: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		if (!(await getSlot(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const art = formText(form, 'art', 20) as SlotKind;
		if (!SLOT_KINDS.includes(art)) return fail(400, { fehler: 'Ungültige Art.' });
		const alle = formText(form, 'typen_alle', 1) === '1';
		const typen = form.getAll('typ').map(String).filter(isUuid);
		// Ohne „alle Typen“ und ohne Auswahl nicht still auf „alle“ zurücksetzen
		if (!alle && !typen.length) {
			return fail(400, { fehler: 'Bitte „alle Typen“ oder mindestens einen Typ wählen.' });
		}
		const r = await updateSlots(who, area.id, [params.id], {
			slotKind: art,
			capacityHalves: formInt(form, 'fassung'),
			active: formText(form, 'gesperrt', 1) !== '1',
			allowedTypeIds: alle ? [] : typen
		});
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Fach geändert.' };
	},
	umbenennen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		if (!(await getSlot(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const r = await renameField(who, area.id, params.id, formText(form, 'name', 40));
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Umbenannt. Der alte Name findet das Feld noch 90 Tage.' };
	}
};
