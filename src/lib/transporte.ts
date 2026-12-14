/**
 * Transporte (Spec Kap. 6.4): Status, erlaubte Übergänge, Eingaben.
 * Gilt im Browser und auf dem Server.
 */
export const TRANSPORT_STATUSES = [
	'requested',
	'confirmed',
	'tentative',
	'proposed',
	'done',
	'withdrawn'
] as const;
export type TransportStatus = (typeof TRANSPORT_STATUSES)[number];

export const TRANSPORT_STATUS_LABELS: Record<TransportStatus, string> = {
	requested: 'angefragt',
	confirmed: 'bestätigt',
	tentative: 'unter Vorbehalt',
	proposed: 'anderer Termin vorgeschlagen',
	done: 'erledigt',
	withdrawn: 'zurückgezogen'
};

/** Noch nicht abgeschlossen */
export const OPEN_STATUSES: TransportStatus[] = ['requested', 'confirmed', 'tentative', 'proposed'];

/** Antworten der Rolle „Transport“ (und Bereichsverwaltung) */
export const ANSWERS = ['confirm', 'tentative', 'propose', 'done'] as const;
export type Answer = (typeof ANSWERS)[number];

export const ANSWER_LABELS: Record<Answer, string> = {
	confirm: 'Bestätigen',
	tentative: 'Unter Vorbehalt',
	propose: 'Anderen Termin vorschlagen',
	done: 'Erledigt'
};

/** Aus welchem Status ist welche Antwort erlaubt? */
export function answerAllowed(status: TransportStatus, a: Answer): boolean {
	if (status === 'done' || status === 'withdrawn') return false;
	// Auf einen eigenen Vorschlag wartet die anfragende Person; erledigen geht trotzdem
	if (status === 'proposed') return a === 'done' || a === 'propose';
	return true;
}

/** Anfragende Person: Vorschlag annehmen bzw. zurückziehen */
export function acceptAllowed(status: TransportStatus): boolean {
	return status === 'proposed';
}
export function withdrawAllowed(status: TransportStatus): boolean {
	return OPEN_STATUSES.includes(status);
}

export const MAX_LINES = 50;
export const MAX_NOTE = 500;
/** Kennungen in der Anfrage: getrennt durch Zeilenumbruch, Komma oder Semikolon */
export const MAX_CODES_INPUT = 3000;

export function splitCodes(raw: string): string[] {
	return raw
		.slice(0, MAX_CODES_INPUT)
		.split(/[\n\r,;]+/)
		.map((c) => c.trim())
		.filter(Boolean);
}

export function transportLabel(n: number): string {
	return `Transport ${n}`;
}

/** „JJJJ-MM-TT“ und „HH:MM“ prüfen; Jahr 2000–2100, echter Kalendertag. */
export function parseLocal(
	date: string,
	time: string
): { y: number; mo: number; d: number; h: number; mi: number } | null {
	const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	const tm = /^(\d{2}):(\d{2})$/.exec(time);
	if (!dm || !tm) return null;
	const [y, mo, d, h, mi] = [dm[1], dm[2], dm[3], tm[1], tm[2]].map(Number);
	if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59) return null;
	const t = new Date(Date.UTC(y, mo - 1, d));
	if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
	return { y, mo, d, h, mi };
}

/** Montag der ISO-Woche zu einem Datum (UTC-Mitternacht). */
export function weekStart(day: Date): Date {
	const t = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
	const wd = (t.getUTCDay() + 6) % 7;
	t.setUTCDate(t.getUTCDate() - wd);
	return t;
}

/** „2026-W51“ → Montag dieser Woche (UTC-Mitternacht), sonst null. */
export function parseWeek(v: string): Date | null {
	const m = /^(\d{4})-W(\d{2})$/.exec(v);
	if (!m) return null;
	const y = Number(m[1]);
	const w = Number(m[2]);
	if (y < 2000 || y > 2100 || w < 1 || w > 53) return null;
	// 4. Januar liegt immer in Woche 1
	const monday = weekStart(new Date(Date.UTC(y, 0, 4)));
	monday.setUTCDate(monday.getUTCDate() + (w - 1) * 7);
	return isoWeek(monday) === v ? monday : null;
}

/** ISO-Woche „2026-W51“ zu einem Datum (Kalendertag). */
export function isoWeek(day: Date): string {
	// Donnerstag derselben Woche bestimmt das Jahr
	const t = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
	t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
	const y = t.getUTCFullYear();
	const firstThursday = new Date(Date.UTC(y, 0, 4));
	firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7));
	const w = 1 + Math.round((t.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
	return `${y}-W${String(w).padStart(2, '0')}`;
}
