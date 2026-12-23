/**
 * Aktionen der Bereichseinstellungen (seit 0.55.0 auf Unterseiten verteilt, Spec Kap. 8).
 * Jede Aktion prüft selbst die Rolle (areaFor … 'einrichten'); die Seiten übernehmen nur
 * die Aktionen, die sie brauchen.
 */
import { fail, type RequestEvent } from '@sveltejs/kit';
import { saveBegriffe } from './begriffe.ts';
import { loadSender, saveSender } from './belege.ts';
import { areaFor, formInt, formText } from './bereich.ts';
import { addRecipient, listRecipients, preselectRecipient, removeRecipient } from './empfaenger.ts';
import {
	addCatalogEntries,
	createAttribute,
	createItemType,
	loadSettings,
	loadUsage,
	moveAttribute,
	updateAttribute,
	updateCatalogEntry,
	updateItemType
} from './einstellungen.ts';
import { readForm } from './form.ts';
import { saveKennfarbe } from './marke.ts';
import { and, eq, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import { personAreaRoles, persons } from './db/schema.ts';

/** Zahl der aktiven Personen mit gültiger Rolle im Bereich (Kachel „Personen“, seit 0.60.0) */
function personenImBereich(areaId: string) {
	return db
		.select({ n: sql<number>`count(distinct ${personAreaRoles.personId})::int` })
		.from(personAreaRoles)
		.innerJoin(persons, and(eq(persons.id, personAreaRoles.personId), eq(persons.status, 'active')))
		.where(
			and(
				eq(personAreaRoles.areaId, areaId),
				sql`(${personAreaRoles.validUntil} is null or ${personAreaRoles.validUntil} > now())`
			)
		);
}

type Ev = RequestEvent<{ slug: string }>;

const fehler = (bereich: string, errors: Record<string, string>) =>
	fail(400, { bereich, fehler: Object.values(errors).join(' ') });

const bereich = (e: Ev) => areaFor(e.locals, e.params.slug, 'einrichten', e.getClientAddress());

/**
 * Rechteprüfung für jede Seite der Einstellungen. Jede Unterseite ruft sie in ihrem eigenen
 * load auf, damit sie nicht allein vom Layout abhängt (Nachprüfung 0.55.0).
 */
export async function nurVerwaltung(e: Pick<Ev, 'locals' | 'params'>) {
	await areaFor(e.locals, e.params.slug, 'einrichten');
	return {};
}

/** Alles, was Übersicht und Unterseiten anzeigen (eine Abfrage-Runde je Seitenaufruf) */
export async function loadEinstellungen(e: Pick<Ev, 'locals' | 'params'>) {
	const { area, who } = await areaFor(e.locals, e.params.slug, 'einrichten');
	const [s, absender, empfaenger, usage] = await Promise.all([
		loadSettings(who.personId, area.id),
		loadSender(who.personId, area.id),
		listRecipients(who.personId, area.id),
		loadUsage(who.personId, area.id)
	]);
	const [{ n: personen }] = await personenImBereich(area.id);
	return {
		personen,
		absender,
		empfaenger: empfaenger.map(({ id, kind, name, address, preselected, usable, mail }) => ({
			id,
			kind,
			name,
			address,
			preselected,
			usable,
			mail
		})),
		types: s.types.map((t) => ({
			id: t.id,
			name: t.name,
			sizeKind: t.sizeKind,
			prefix: t.codePrefix,
			separator: t.codeSeparator,
			digits: t.codeDigits,
			nextNumber: t.nextNumber,
			active: t.active,
			uses: usage.types.get(t.id) ?? 0
		})),
		attrs: s.attrs.map((a) => ({
			id: a.id,
			name: a.name,
			type: a.type,
			choices: a.choices,
			required: a.required,
			active: a.active,
			uses: usage.attrs.get(a.id) ?? 0
		})),
		entries: s.entries.map((x) => ({
			id: x.id,
			catalog: x.catalog,
			label: x.label,
			active: x.active,
			proposed: x.proposed,
			groupId: x.groupId,
			uses: usage.entries.get(x.id) ?? 0
		})),
		groups: usage.groups
	};
}

/** Eigene Begriffe des Bereichs (Teil, Träger, Änderungsschein) */
export async function begriffe(e: Ev) {
	const { area, who } = await bereich(e);
	const r = await saveBegriffe(who, area.id, await readForm(e.request));
	if (!r.ok)
		return fail(400, {
			bereich: 'begriffe',
			fehler: r.message ?? 'Bitte die markierten Begriffe prüfen.',
			begriffFehler: r.errors
		});
	return { bereich: 'begriffe', meldung: 'Gespeichert.' };
}

/** Kennfarbe des Bereichs (Punkt in der Auswahl, Streifen unter dem Kopf) */
export async function kennfarbe(e: Ev) {
	const { area, who } = await bereich(e);
	const wert = formText(await readForm(e.request), 'kennfarbe', 20);
	const r = await saveKennfarbe(who, area.id, wert);
	if (!r.ok) return fail(400, { bereich: 'kennfarbe', fehler: r.message, kennfarbe: wert });
	return { bereich: 'kennfarbe', meldung: 'Gespeichert.' };
}

/** Absender im Kopf von Lieferschein und Zoll-Warenliste */
export async function absender(e: Ev) {
	const { area, who } = await bereich(e);
	const r = await saveSender(who, area.id, formText(await readForm(e.request), 'absender', 1000));
	if (!r.ok) return fehler('belege', { absender: r.message });
	return { bereich: 'belege', meldung: 'Gespeichert.' };
}

/** Empfänger von Änderungsscheinen: Person mit Rolle oder Postfach bzw. Verteiler */
export async function empfaengerPerson(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const r = await addRecipient(who, area.id, {
		personId: formText(f, 'person', 40),
		preselected: formText(f, 'vorauswahl', 2) === '1'
	});
	if (!r.ok) return fehler('empfaenger_person', { person: r.message });
	return { bereich: 'empfaenger', meldung: 'Empfänger hinzugefügt.' };
}

export async function empfaengerPostfach(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const eingabe = {
		label: formText(f, 'bezeichnung', 100),
		address: formText(f, 'adresse', 300),
		preselected: formText(f, 'vorauswahl', 2) === '1'
	};
	const r = await addRecipient(who, area.id, eingabe);
	if (!r.ok)
		return fail(400, { bereich: 'empfaenger_postfach', fehler: r.message, werte: eingabe });
	return { bereich: 'empfaenger', meldung: 'Empfänger hinzugefügt.' };
}

export async function empfaengerVorauswahl(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const an = formText(f, 'an', 1) === '1';
	if (!(await preselectRecipient(who, area.id, formText(f, 'id', 40), an)))
		return fehler('empfaenger', { id: 'Der Empfänger steht nicht mehr in der Liste.' });
	return { bereich: 'empfaenger', meldung: an ? 'Vorausgewählt.' : 'Nicht mehr vorausgewählt.' };
}

export async function empfaengerEntfernen(e: Ev) {
	const { area, who } = await bereich(e);
	if (!(await removeRecipient(who, area.id, formText(await readForm(e.request), 'id', 40))))
		return fehler('empfaenger', { id: 'Der Empfänger steht nicht mehr in der Liste.' });
	return { bereich: 'empfaenger', meldung: 'Empfänger entfernt.' };
}

export async function artNeu(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const r = await createItemType(who, area.id, {
		name: formText(f, 'name', 60),
		sizeKind: formText(f, 'groesse', 20),
		prefix: formText(f, 'vorsilbe', 6),
		separator: formText(f, 'trenner', 1),
		digits: formInt(f, 'stellen')
	});
	if (!r.ok) return fehler('arten', r.errors);
	return { bereich: 'arten', meldung: 'Art angelegt.' };
}

export async function artAendern(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const r = await updateItemType(who, area.id, formText(f, 'id', 40), {
		name: formText(f, 'name', 60),
		sizeKind: formText(f, 'groesse', 20),
		active: formText(f, 'aktiv', 1) === '1'
	});
	if (!r.ok) return fehler('arten', r.errors);
	return { bereich: 'arten', meldung: 'Art gespeichert.' };
}

export async function merkmalNeu(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const r = await createAttribute(who, area.id, {
		name: formText(f, 'name', 60),
		type: formText(f, 'typ', 20),
		choices: formText(f, 'werte', 12000),
		required: formText(f, 'pflicht', 1) === '1'
	});
	if (!r.ok) return fehler('merkmale', r.errors);
	return { bereich: 'merkmale', meldung: 'Merkmal angelegt.' };
}

export async function merkmalAendern(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const r = await updateAttribute(who, area.id, formText(f, 'id', 40), {
		name: formText(f, 'name', 60),
		choices: formText(f, 'werte', 12000),
		required: formText(f, 'pflicht', 1) === '1',
		active: formText(f, 'aktiv', 1) === '1'
	});
	if (!r.ok) return fehler('merkmale', r.errors);
	return { bereich: 'merkmale', meldung: 'Merkmal gespeichert.' };
}

export async function merkmalSchieben(e: Ev) {
	const { area, who } = await bereich(e);
	const f = await readForm(e.request);
	const richtung = formText(f, 'richtung', 10);
	if (richtung !== 'hoch' && richtung !== 'runter')
		return fehler('merkmale', { form: 'Unbekannte Richtung.' });
	const r = await moveAttribute(who, area.id, formText(f, 'id', 40), richtung);
	if (!r.ok) return fehler('merkmale', r.errors);
	return {};
}

/** Prüfstatus bzw. Orte außerhalb: nur der Katalog der Seite ist erlaubt */
export function katalogNeu(katalog: 'check' | 'place') {
	return async (e: Ev) => {
		const { area, who } = await bereich(e);
		const f = await readForm(e.request);
		const r = await addCatalogEntries(who, area.id, katalog, formText(f, 'eintraege', 6000));
		if (!r.ok) return fehler(katalog, r.errors);
		return {
			bereich: katalog,
			meldung: `${r.added} hinzugefügt${r.skipped ? `, ${r.skipped} gab es schon` : ''}.`
		};
	};
}

export function katalogAendern(katalog: 'check' | 'place') {
	return async (e: Ev) => {
		const { area, who } = await bereich(e);
		const f = await readForm(e.request);
		const r = await updateCatalogEntry(
			who,
			area.id,
			formText(f, 'id', 40),
			{ label: formText(f, 'name', 60), active: formText(f, 'aktiv', 1) === '1' },
			katalog
		);
		if (!r.ok) return fehler(katalog, r.errors);
		return { bereich: katalog, meldung: 'Gespeichert.' };
	};
}
