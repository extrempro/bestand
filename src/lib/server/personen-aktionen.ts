/**
 * Formular-Aktionen für Personen und Rollen (seit 0.60.0), gemeinsam für „Verwaltung ›
 * Personen“ (System-Admins, jeder Bereich) und „Einstellungen › Personen“ (Bereichs-
 * verwaltung, nur der eigene Bereich: der Bereich kommt dort aus der Adresse, nie aus dem
 * Formular).
 */
import { fail, redirect } from '@sveltejs/kit';
import { readForm } from './form.ts';
import { formText } from './bereich.ts';
import { rolleEntziehen, rolleGeben, suchePersonen, uuidOk, type Who } from './personen.ts';

/** Ausgewählte Person aus der Suche: „p:<personId>“ oder „e:<oid>:<mail>“ */
export function treffer(v: string): {
	personId?: string;
	neu?: { oid: string; name: string; mail: string };
} {
	const p = /^p:([0-9a-f-]{36})$/.exec(v);
	if (p && uuidOk(p[1])) return { personId: p[1] };
	const e = /^e:([0-9a-f-]{36}):(.{3,320})$/.exec(v);
	if (e && uuidOk(e[1])) return { neu: { oid: e[1], name: '', mail: e[2] } };
	return {};
}

export async function suche(who: Who, url: URL, areaId: string | null) {
	const q = (url.searchParams.get('q') ?? '').slice(0, 60);
	if (!q.trim()) return { q, treffer: [], fehler: undefined };
	return { q, ...(await suchePersonen(who, q, areaId)) };
}

/**
 * Rolle geben. `bereich` ist fest (Bereichsverwaltung) oder `null`: dann aus dem Formular
 * (nur System-Admins, rolleGeben prüft, dass es den Bereich gibt).
 */
export async function geben(request: Request, who: Who, bereich: string | null, weiter: string) {
	const form = await readForm(request);
	const areaId = bereich ?? formText(form, 'areaId', 40);
	if (!uuidOk(areaId)) return fail(400, { fehler: 'Bitte einen Bereich wählen.' });
	const wahl = treffer(formText(form, 'person', 400));
	if (!wahl.personId && !wahl.neu)
		return fail(400, { fehler: 'Bitte eine Person aus der Suche wählen.' });
	const r = await rolleGeben(who, {
		areaId,
		role: formText(form, 'role', 30),
		personId: wahl.personId,
		neu: wahl.neu,
		bis: formText(form, 'bis', 20)
	});
	if (!r.ok) return fail(400, { fehler: r.fehler });
	redirect(303, weiter.replace('{id}', r.personId));
}

export async function entziehen(request: Request, who: Who, areaId: string | null) {
	const form = await readForm(request);
	const bereich = areaId ?? formText(form, 'areaId', 40);
	const r = await rolleEntziehen(who, {
		personId: formText(form, 'personId', 40),
		areaId: bereich,
		role: formText(form, 'role', 30)
	});
	if (!r.ok) return fail(400, { fehler: r.fehler });
	return { meldung: 'Rolle entzogen. Sie gilt ab sofort nicht mehr.' };
}
