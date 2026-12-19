import { fail } from '@sveltejs/kit';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import {
	addCatalogEntries,
	createAttribute,
	createItemType,
	loadSettings,
	updateAttribute,
	updateCatalogEntry,
	updateItemType
} from '#lib/server/einstellungen.ts';
import { loadSender, saveSender } from '#lib/server/belege.ts';
import { saveBegriffe } from '#lib/server/begriffe.ts';
import { loadWorkshopMail, saveWorkshopMail } from '#lib/server/aenderungen.ts';
import { saveKennfarbe } from '#lib/server/marke.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Nur die Bereichsverwaltung pflegt Arten, Merkmale und Kataloge. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einrichten');
	const [s, absender, werkstatt] = await Promise.all([
		loadSettings(who.personId, area.id),
		loadSender(who.personId, area.id),
		loadWorkshopMail(who.personId, area.id)
	]);
	return {
		absender,
		werkstatt,
		types: s.types.map((t) => ({
			id: t.id,
			name: t.name,
			sizeKind: t.sizeKind,
			prefix: t.codePrefix,
			separator: t.codeSeparator,
			digits: t.codeDigits,
			nextNumber: t.nextNumber,
			active: t.active
		})),
		attrs: s.attrs.map((a) => ({
			id: a.id,
			name: a.name,
			type: a.type,
			choices: a.choices,
			required: a.required,
			active: a.active
		})),
		entries: s.entries.map((e) => ({
			id: e.id,
			catalog: e.catalog,
			label: e.label,
			active: e.active,
			proposed: e.proposed
		}))
	};
};

const fehler = (bereich: string, errors: Record<string, string>) =>
	fail(400, { bereich, fehler: Object.values(errors).join(' ') });

export const actions: Actions = {
	/** Eigene Begriffe des Bereichs (Teil, Träger, Änderungsschein) */
	begriffe: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const r = await saveBegriffe(who, area.id, await readForm(request));
		if (!r.ok)
			return fail(400, {
				bereich: 'begriffe',
				fehler: r.message ?? 'Bitte die markierten Begriffe prüfen.',
				begriffFehler: r.errors
			});
		return { bereich: 'begriffe', meldung: 'Gespeichert.' };
	},
	/** Kennfarbe des Bereichs (Punkt in der Auswahl, Streifen unter dem Kopf) */
	kennfarbe: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const kennfarbe = formText(await readForm(request), 'kennfarbe', 20);
		const r = await saveKennfarbe(who, area.id, kennfarbe);
		if (!r.ok) return fail(400, { bereich: 'kennfarbe', fehler: r.message, kennfarbe });
		return { bereich: 'kennfarbe', meldung: 'Gespeichert.' };
	},
	/** Absender im Kopf von Lieferschein und Zoll-Warenliste */
	absender: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const r = await saveSender(who, area.id, formText(await readForm(request), 'absender', 1000));
		if (!r.ok) return fehler('belege', { absender: r.message });
		return { bereich: 'belege', meldung: 'Gespeichert.' };
	},
	/** Postfach der Werkstatt für Änderungsscheine (Mail nur mit Link) */
	werkstatt: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const r = await saveWorkshopMail(
			who,
			area.id,
			formText(await readForm(request), 'werkstatt', 300)
		);
		if (!r.ok) return fehler('werkstatt', { werkstatt: r.message });
		return { bereich: 'werkstatt', meldung: 'Gespeichert.' };
	},
	art_neu: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const r = await createItemType(who, area.id, {
			name: formText(f, 'name', 60),
			sizeKind: formText(f, 'groesse', 20),
			prefix: formText(f, 'vorsilbe', 6),
			separator: formText(f, 'trenner', 1),
			digits: formInt(f, 'stellen')
		});
		if (!r.ok) return fehler('arten', r.errors);
		return { bereich: 'arten', meldung: 'Art angelegt.' };
	},
	art_aendern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const r = await updateItemType(who, area.id, formText(f, 'id', 40), {
			name: formText(f, 'name', 60),
			sizeKind: formText(f, 'groesse', 20),
			active: formText(f, 'aktiv', 1) === '1'
		});
		if (!r.ok) return fehler('arten', r.errors);
		return { bereich: 'arten', meldung: 'Art gespeichert.' };
	},
	merkmal_neu: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const r = await createAttribute(who, area.id, {
			name: formText(f, 'name', 60),
			type: formText(f, 'typ', 20),
			choices: formText(f, 'werte', 12000),
			required: formText(f, 'pflicht', 1) === '1'
		});
		if (!r.ok) return fehler('merkmale', r.errors);
		return { bereich: 'merkmale', meldung: 'Merkmal angelegt.' };
	},
	merkmal_aendern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const r = await updateAttribute(who, area.id, formText(f, 'id', 40), {
			name: formText(f, 'name', 60),
			choices: formText(f, 'werte', 12000),
			required: formText(f, 'pflicht', 1) === '1',
			active: formText(f, 'aktiv', 1) === '1'
		});
		if (!r.ok) return fehler('merkmale', r.errors);
		return { bereich: 'merkmale', meldung: 'Merkmal gespeichert.' };
	},
	katalog_neu: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const katalog = formText(f, 'katalog', 10);
		const r = await addCatalogEntries(who, area.id, katalog, formText(f, 'eintraege', 6000));
		if (!r.ok) return fehler(katalog, r.errors);
		return {
			bereich: katalog,
			meldung: `${r.added} hinzugefügt${r.skipped ? `, ${r.skipped} gab es schon` : ''}.`
		};
	},
	katalog_aendern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const f = await readForm(request);
		const katalog = formText(f, 'katalog', 10);
		const r = await updateCatalogEntry(who, area.id, formText(f, 'id', 40), {
			label: formText(f, 'name', 60),
			active: formText(f, 'aktiv', 1) === '1'
		});
		if (!r.ok) return fehler(katalog, r.errors);
		return { bereich: katalog, meldung: 'Gespeichert.' };
	}
};
