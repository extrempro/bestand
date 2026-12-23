/** Kürzel und Stichtag eines Projekts (Spec Kap. 6.5, seit 0.69.0). */

/** 1 bis 8 Großbuchstaben oder Ziffern; Eingabe in Kleinbuchstaben und mit Leerzeichen ist erlaubt */
const KUERZEL = /^[A-ZÄÖÜ0-9]{1,8}$/;
export const KUERZEL_HILFE = '1 bis 8 Buchstaben oder Ziffern, ohne Leerzeichen.';

/** Kürzel aus dem Formular: '' = keins, null = ungültig */
export function parseKuerzel(raw: string): string | null {
	const v = raw.normalize('NFC').replace(/\s+/g, '').toUpperCase();
	return v === '' || KUERZEL.test(v) ? v : null;
}

/** Datum aus dem Formular (JJJJ-MM-TT): '' = keins, null = ungültig */
export function parseTag(raw: string): string | null {
	const v = raw.trim();
	if (!v) return '';
	if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(v)) return null;
	const d = new Date(`${v}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : null;
}

const TAG = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });
/** Datum ohne Uhrzeit anzeigen, z. B. „24.12.2026“ */
export const formatTag = (v: string) => TAG.format(new Date(`${v}T00:00:00Z`));

/** „AB · Projekt A“ bzw. nur der Titel */
export const projektName = (p: { title: string; code: string | null }) =>
	p.code ? `${p.code} · ${p.title}` : p.title;
