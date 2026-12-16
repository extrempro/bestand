/**
 * Lagermodell ohne Datenbank (Spec Kap. 6.2): Nummernschema aus Bausteinen,
 * Bezeichnungen erzeugen und für Suche und Scan vereinheitlichen.
 * Gilt auf dem Server und im Browser (Vorschau).
 */
import type { Begriffe } from './begriffe.ts';

export type SchemePart = 'row' | 'level' | 'place';

export interface SchemeStep {
	part: SchemePart;
	/** Zahl („07“) oder Buchstabe („B“) */
	style: 'number' | 'letter';
	/** Stellen bei Zahlen (führende Nullen), 1–3 */
	digits: number;
}

export interface NumberScheme {
	rows: number;
	levels: number;
	places: number;
	/** Reihenfolge der Bausteine in der Bezeichnung; Teile mit nur einem Wert dürfen fehlen */
	steps: SchemeStep[];
	separator: '' | ' ' | '-';
	prefix: string;
	/** Ebene 1 (bzw. „A“) ist die unterste Ebene */
	levelFromBottom: boolean;
}

export const LIMITS = { rows: 99, levels: 26, places: 99, slots: 2000 } as const;

export const SLOT_KINDS = ['carrier', 'mixed', 'parts', 'stock', 'locked'] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

/** Beschriftung der Fach-Art mit den Begriffen des Bereichs. */
export function slotKindLabel(k: SlotKind, B: Begriffe): string {
	switch (k) {
		case 'carrier':
			return B.traeger.mehr;
		case 'mixed':
			return `${B.traeger.mehr} und lose ${B.teil.mehr}`;
		case 'parts':
			return `lose ${B.teil.mehr}`;
		case 'stock':
			return 'Mengenartikel';
		default:
			return 'gesperrt';
	}
}

/** Dürfen in diesem Fach Träger stehen? */
export function acceptsCarriers(kind: SlotKind): boolean {
	return kind === 'carrier' || kind === 'mixed';
}

function letter(n: number): string {
	return String.fromCharCode(64 + n);
}

function formatValue(step: SchemeStep, n: number): string {
	if (step.style === 'letter') return letter(n);
	return String(n).padStart(step.digits, '0');
}

/**
 * Bezeichnung eines Fachs. `level` ist die Ebene von unten gezählt (1 = unten);
 * bei levelFromBottom = false wird von oben gezählt.
 */
export function slotLabel(s: NumberScheme, row: number, level: number, place: number): string {
	const values: Record<SchemePart, number> = {
		row,
		level: s.levelFromBottom ? level : s.levels - level + 1,
		place
	};
	return s.prefix + s.steps.map((st) => formatValue(st, values[st.part])).join(s.separator);
}

export type SchemeProblem = string;

/** Prüft ein Schema; gibt verständliche Fehler zurück (leer = in Ordnung). */
export function checkScheme(s: NumberScheme): SchemeProblem[] {
	const p: SchemeProblem[] = [];
	const int = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
	if (!int(s.rows, 1, LIMITS.rows)) p.push(`Reihen: 1 bis ${LIMITS.rows}.`);
	if (!int(s.levels, 1, LIMITS.levels)) p.push(`Ebenen: 1 bis ${LIMITS.levels}.`);
	if (!int(s.places, 1, LIMITS.places)) p.push(`Plätze je Ebene: 1 bis ${LIMITS.places}.`);
	if (p.length) return p;
	if (s.rows * s.levels * s.places > LIMITS.slots) {
		p.push(`Höchstens ${LIMITS.slots} Fächer je Lagerblock.`);
	}
	if (!/^[A-Za-z0-9]{0,4}$/.test(s.prefix))
		p.push('Vorsilbe: höchstens 4 Buchstaben oder Ziffern.');
	const parts = s.steps.map((st) => st.part);
	if (new Set(parts).size !== parts.length) p.push('Jeder Baustein darf nur einmal vorkommen.');
	const counts: Record<SchemePart, number> = { row: s.rows, level: s.levels, place: s.places };
	for (const part of ['row', 'level', 'place'] as const) {
		if (counts[part] > 1 && !parts.includes(part)) {
			p.push(`Baustein „${PART_LABELS[part]}“ fehlt, sonst sind Bezeichnungen doppelt.`);
		}
	}
	for (const st of s.steps) {
		if (st.style === 'letter' && counts[st.part] > 26) {
			p.push(`${PART_LABELS[st.part]}: als Buchstabe höchstens 26.`);
		}
		if (st.style === 'number' && (!Number.isInteger(st.digits) || st.digits < 1 || st.digits > 3)) {
			p.push(`${PART_LABELS[st.part]}: 1 bis 3 Stellen.`);
		}
	}
	return p;
}

export const PART_LABELS: Record<SchemePart, string> = {
	row: 'Reihe',
	level: 'Ebene',
	place: 'Platz'
};

/**
 * Suchschlüssel: Großbuchstaben, ohne Leerzeichen und Trennzeichen, Zahlen
 * ohne führende Nullen. „07 B 03“, „7b3“ und „7-B-3“ ergeben „7B3“.
 */
export function searchKey(input: string): string {
	return cleanLabel(input)
		.toUpperCase()
		.replace(/[\s\-_./·]+/g, '|')
		.replace(/[^\p{L}\p{N}|]/gu, '')
		.split('|')
		.map((part) => part.replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, '')))
		.join('');
}

/**
 * Bezeichnung bereinigen: Unicode vereinheitlichen (NFKC), unsichtbare und
 * Steuerzeichen entfernen (auch Richtungs- und Null-Breite-Zeichen),
 * Leerraum zusammenfassen. Verhindert Bezeichnungen, die anders aussehen als sie sind.
 */
export function cleanLabel(v: string, max = 200): string {
	const t = v
		.normalize('NFKC')
		.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ')
		// unsichtbare Zeichen anderer Kategorien (Füllzeichen, leeres Braille, CGJ …)
		.replace(/[\p{Default_Ignorable_Code_Point}\u115F\u1160\u3164\uFFA0\u2800]/gu, '')
		// kombinierende Zeichen ohne Grundzeichen
		.replace(/(^|\s)\p{M}+/gu, '$1')
		.replace(/\s+/g, ' ')
		.trim();
	// nach Zeichen kürzen, nicht nach UTF-16-Einheiten (kein halbes Emoji)
	return t.length <= max ? t : Array.from(t).slice(0, max).join('');
}

/** Eingabe für Platz oder Träger prüfen: Länge und Zeichen (Scan-Eingaben sind Nutzereingaben). */
export function validLookup(input: string): boolean {
	return input.length > 0 && input.length <= 40 && /^[\p{L}\p{N}\s\-_./·]+$/u.test(input);
}

/** Halbe Plätze als Text: 3 → „1,5“. */
export function halves(n: number): string {
	return (n / 2).toLocaleString('de-DE');
}

/** Name einer Ebene nach dem Schema („Ebene B“ oder „Ebene 2“), unten zusätzlich gekennzeichnet. */
export function levelName(s: NumberScheme | null | undefined, level: number): string {
	const step = s?.steps.find((x) => x.part === 'level');
	const n = s && !s.levelFromBottom ? s.levels - level + 1 : level;
	const value = step?.style === 'letter' ? String.fromCharCode(64 + n) : String(n);
	return `Ebene ${value}${level === 1 ? ' (unten)' : ''}`;
}
