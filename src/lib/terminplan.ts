/**
 * Terminplan-Schnittstelle (Spec Kap. 6.5, 10): Projekte und Termine lesen.
 *
 * Die Feldnamen der echten Schnittstelle stehen nicht im Repository (öffentlich,
 * Vertraulichkeit). Welche Felder wohin gehören, stellt die IT in der Verwaltung
 * ein (`Mapping`); hier stehen nur das neutrale Zielmodell und die Umwandlung.
 * Personennamen werden nie übernommen.
 */

/** Weg zu einem Wert, Teile mit Punkt getrennt, z. B. „data.items“ oder „title“. */
export type FieldPath = string;

export const DATE_FORMATS = {
	iso: 'ISO 8601 mit Zeitzone (z. B. 2027-01-23T19:00:00+01:00)',
	local: 'Ortszeit ohne Zeitzone (z. B. 2027-01-23 19:00:00, Europe/Berlin)'
} as const;
export type DateFormat = keyof typeof DATE_FORMATS;

export interface Mapping {
	/** Liste der Projekte in der Antwort; leer = die Antwort selbst ist die Liste */
	projects: FieldPath;
	projectKey: FieldPath;
	projectTitle: FieldPath;
	projectSubtitle: FieldPath;
	projectCategory: FieldPath;
	/** Liste der Termine innerhalb eines Projekts */
	events: FieldPath;
	eventKey: FieldPath;
	eventStart: FieldPath;
	eventEnd: FieldPath;
	eventLocation: FieldPath;
	eventKind: FieldPath;
	dateFormat: DateFormat;
}

export const MAPPING_FIELDS: {
	key: Exclude<keyof Mapping, 'dateFormat'>;
	label: string;
	required: boolean;
}[] = [
	{ key: 'projects', label: 'Liste der Projekte (leer = ganze Antwort)', required: false },
	{ key: 'projectKey', label: 'Projekt: eindeutige Kennung', required: true },
	{ key: 'projectTitle', label: 'Projekt: Titel', required: true },
	{ key: 'projectSubtitle', label: 'Projekt: Untertitel', required: false },
	{ key: 'projectCategory', label: 'Projekt: Kategorie', required: false },
	{ key: 'events', label: 'Liste der Termine im Projekt', required: true },
	{ key: 'eventKey', label: 'Termin: eindeutige Kennung', required: true },
	{ key: 'eventStart', label: 'Termin: Beginn', required: true },
	{ key: 'eventEnd', label: 'Termin: Ende', required: false },
	{ key: 'eventLocation', label: 'Termin: Ort', required: false },
	{ key: 'eventKind', label: 'Termin: Art', required: false }
];

const PATH = /^[A-Za-z0-9_-]{1,40}(\.[A-Za-z0-9_-]{1,40}){0,4}$/;
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

export function validPath(p: string, required: boolean): boolean {
	if (p === '') return !required;
	return PATH.test(p) && !p.split('.').some((s) => FORBIDDEN.has(s));
}

/** Prüft eine Zuordnung aus dem Formular; gibt Fehler je Feld zurück. */
export function checkMapping(input: Record<string, string>): {
	mapping?: Mapping;
	errors: Record<string, string>;
} {
	const errors: Record<string, string> = {};
	const m: Record<string, string> = {};
	for (const f of MAPPING_FIELDS) {
		const v = (input[f.key] ?? '').trim();
		if (!validPath(v, f.required)) {
			errors[f.key] =
				f.required && !v ? 'Pflichtfeld.' : 'Feldnamen mit Punkt getrennt, z. B. „data.items“.';
		}
		m[f.key] = v;
	}
	const df = input.dateFormat ?? '';
	if (!Object.hasOwn(DATE_FORMATS, df)) errors.dateFormat = 'Bitte ein Format wählen.';
	if (Object.keys(errors).length) return { errors };
	return {
		mapping: { ...(m as Omit<Mapping, 'dateFormat'>), dateFormat: df as DateFormat },
		errors
	};
}

/** Wert über einen Weg lesen; nur eigene Eigenschaften, nie über den Prototyp. */
export function pick(obj: unknown, path: FieldPath): unknown {
	if (path === '') return obj;
	let cur: unknown = obj;
	for (const part of path.split('.')) {
		if (cur === null || typeof cur !== 'object' || Array.isArray(cur)) return undefined;
		if (FORBIDDEN.has(part) || !Object.hasOwn(cur, part)) return undefined;
		cur = (cur as Record<string, unknown>)[part];
	}
	return cur;
}

/** Text aus Zahl oder Zeichenkette, ohne Steuerzeichen, gekürzt; sonst null. */
function textOf(v: unknown, max: number): string | null {
	if (typeof v === 'number' && Number.isFinite(v)) return String(v);
	if (typeof v !== 'string') return null;
	const t = v
		.normalize('NFKC')
		.replace(/<[^>]*>/g, ' ')
		.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return t ? Array.from(t).slice(0, max).join('') : null;
}

/** Zulässige Jahre für Termine (alles andere ist ein Fehler der Quelle). */
export const YEARS = { min: 2000, max: 2100 };

/** Wie Date.UTC, aber auch für Jahre unter 100 richtig. */
function utc(y: number, mo: number, d: number, h: number, mi: number, s: number): number {
	const t = new Date(Date.UTC(2000, mo - 1, d, h, mi, s));
	t.setUTCFullYear(y);
	return t.getTime();
}

/** Ortszeit Europe/Berlin → UTC (auch an den Tagen der Zeitumstellung). */
export function berlinToUtc(
	y: number,
	mo: number,
	d: number,
	h: number,
	mi: number,
	s: number
): Date {
	const guess = utc(y, mo, d, h, mi, s);
	const offset = (t: number) => {
		const parts = new Intl.DateTimeFormat('en-US', {
			timeZone: 'Europe/Berlin',
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		}).formatToParts(new Date(t));
		const g = (k: string) => Number(parts.find((p) => p.type === k)!.value);
		return utc(g('year'), g('month'), g('day'), g('hour'), g('minute'), g('second')) - t;
	};
	let t = guess - offset(guess);
	t = guess - offset(t);
	return new Date(t);
}

/** Gibt es diesen Kalendertag (kein 30. Februar)? */
function realDay(y: number, mo: number, d: number): boolean {
	const t = new Date(utc(y, mo, d, 12, 0, 0));
	return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/**
 * Zeitpunkt lesen. Nur gültige Kalendertage und Uhrzeiten (kein 30. Februar,
 * kein 24:00) und Jahre in YEARS – sonst null (Termin wird übersprungen).
 */
export function parseDate(v: unknown, format: DateFormat): Date | null {
	if (typeof v !== 'string' || v.length > 40) return null;
	const re =
		format === 'iso'
			? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(?:Z|[+-](\d{2}):(\d{2}))$/
			: /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
	const m = re.exec(v);
	if (!m) return null;
	const [y, mo, d, h, mi, sec] = m.slice(1, 7).map((x) => Number(x ?? 0));
	if (y < YEARS.min || y > YEARS.max || mo < 1 || mo > 12 || !realDay(y, mo, d)) return null;
	if (h > 23 || mi > 59 || sec > 59) return null;
	if (format === 'iso') {
		if (m[7] !== undefined && (Number(m[7]) > 14 || Number(m[8]) > 59)) return null;
		const t = new Date(v);
		return Number.isNaN(t.getTime()) ? null : t;
	}
	return berlinToUtc(y, mo, d, h, mi, sec);
}

export interface ImportEvent {
	key: string;
	start: Date;
	end: Date | null;
	location: string | null;
	kind: string | null;
}
export interface ImportProject {
	key: string;
	title: string;
	subtitle: string | null;
	category: string | null;
	/** null = Terminliste fehlt in der Antwort; vorhandene Termine bleiben dann */
	events: ImportEvent[] | null;
}
export interface ImportResult {
	projects: ImportProject[];
	/** Übersprungen, weil unlesbar (nur Anzahl, keine Rohdaten) */
	skipped: { projects: number; events: number };
}

export const LIMITS = { projects: 5000, eventsPerProject: 2000, events: 50_000 };

export class MappingError extends Error {}

/** Antwort der Schnittstelle mit der Zuordnung in das eigene Modell umwandeln. */
export function mapResponse(body: unknown, m: Mapping): ImportResult {
	const list = pick(body, m.projects);
	if (!Array.isArray(list)) throw new MappingError('Die Liste der Projekte wurde nicht gefunden.');
	if (list.length > LIMITS.projects)
		throw new MappingError(`Mehr als ${LIMITS.projects} Projekte.`);
	const skipped = { projects: 0, events: 0 };
	const seen = new Set<string>();
	const projects: ImportProject[] = [];
	let total = 0;
	for (const p of list) {
		const key = textOf(pick(p, m.projectKey), 80);
		const title = textOf(pick(p, m.projectTitle), 120);
		if (!key || !title || seen.has(key)) {
			skipped.projects++;
			continue;
		}
		seen.add(key);
		const rawEvents = pick(p, m.events);
		const events: ImportEvent[] = [];
		const eventKeys = new Set<string>();
		if (!Array.isArray(rawEvents)) skipped.events++;
		else {
			for (const e of rawEvents.slice(0, LIMITS.eventsPerProject)) {
				const ek = textOf(pick(e, m.eventKey), 80);
				const start = parseDate(pick(e, m.eventStart), m.dateFormat);
				if (!ek || !start || eventKeys.has(ek)) {
					skipped.events++;
					continue;
				}
				eventKeys.add(ek);
				const end = m.eventEnd ? parseDate(pick(e, m.eventEnd), m.dateFormat) : null;
				events.push({
					key: ek,
					start,
					end: end && end >= start ? end : null,
					location: m.eventLocation ? textOf(pick(e, m.eventLocation), 120) : null,
					kind: m.eventKind ? textOf(pick(e, m.eventKind), 60) : null
				});
			}
			skipped.events += Math.max(0, rawEvents.length - LIMITS.eventsPerProject);
		}
		total += events.length;
		if (total > LIMITS.events) throw new MappingError(`Mehr als ${LIMITS.events} Termine.`);
		projects.push({
			key,
			title,
			subtitle: m.projectSubtitle ? textOf(pick(p, m.projectSubtitle), 160) : null,
			category: m.projectCategory ? textOf(pick(p, m.projectCategory), 60) : null,
			events: Array.isArray(rawEvents) ? events : null
		});
	}
	return { projects, skipped };
}

/**
 * Plausibilität vor dem Übernehmen (Muster aus einem bestehenden Projekt):
 * keine Projekte oder weniger als die Hälfte der Projekte bzw. Termine des
 * letzten guten Abrufs → alter Stand bleibt.
 */
export function plausible(
	projects: number,
	events: number,
	lastGood: { projects: number; events: number } | null
): { ok: true } | { ok: false; reason: string } {
	if (projects === 0) return { ok: false, reason: 'Die Schnittstelle liefert keine Projekte.' };
	if (lastGood && lastGood.projects > 0 && projects * 2 < lastGood.projects) {
		return {
			ok: false,
			reason: `Nur ${projects} statt zuletzt ${lastGood.projects} Projekte – weniger als die Hälfte.`
		};
	}
	if (lastGood && lastGood.events > 0 && events * 2 < lastGood.events) {
		return {
			ok: false,
			reason: `Nur ${events} statt zuletzt ${lastGood.events} Termine – weniger als die Hälfte.`
		};
	}
	return { ok: true };
}
