/**
 * Begriffe je Bereich (Spec Kap. 6.10, docs/design.md „Begriffe“): Die
 * Bereichsverwaltung benennt Teil, Träger, Änderungsschein und Zusammenstellung um, die
 * System-Verwaltung das Projekt (gilt für alle Bereiche). Gespeichert werden
 * Einzahl, Mehrzahl und Geschlecht, damit Artikel und Endungen passen.
 *
 * Die neutralen Begriffe unten sind die Vorgabe; Fachbegriffe eines Betreibers
 * stehen nur in der Datenbank (CLAUDE.md, Projektregel).
 */
export const GENERA = ['m', 'f', 'n'] as const;
export type Genus = (typeof GENERA)[number];
export const GENUS_LABELS: Record<Genus, string> = { m: 'der', f: 'die', n: 'das' };

export interface Begriff {
	ein: string;
	mehr: string;
	genus: Genus;
	/** nur Projekt: wie der Stichtag heißt (seit 0.69.0), sonst „Beginn“ */
	datum?: string;
}

export const BEREICHS_BEGRIFFE = ['teil', 'traeger', 'aenderung', 'gruppe'] as const;
export type BereichsBegriff = (typeof BEREICHS_BEGRIFFE)[number];
export type Begriffe = Record<BereichsBegriff | 'projekt', Begriff>;

export const STANDARD: Begriffe = {
	teil: { ein: 'Teil', mehr: 'Teile', genus: 'n' },
	traeger: { ein: 'Träger', mehr: 'Träger', genus: 'm' },
	aenderung: { ein: 'Änderungsschein', mehr: 'Änderungsscheine', genus: 'm' },
	gruppe: { ein: 'Zusammenstellung', mehr: 'Zusammenstellungen', genus: 'f' },
	projekt: { ein: 'Projekt', mehr: 'Projekte', genus: 'n' }
};

export const BEGRIFF_TITEL: Record<keyof Begriffe, string> = {
	teil: 'Teil',
	traeger: 'Träger',
	aenderung: 'Änderungsschein',
	gruppe: 'Zusammenstellung',
	projekt: 'Projekt'
};

/** Ein Wort oder wenige: Buchstaben, Ziffern, Leerzeichen, Bindestrich; 2–30 Zeichen. */
const WORT = /^[\p{L}\p{N}][\p{L}\p{N} -]{0,28}[\p{L}\p{N}]$/u;
export const validWort = (s: string) => WORT.test(s) && !/\s{2,}/.test(s);

/** Prüft einen Begriff aus Formular oder Datenbank; null bei ungültig. */
export function parseBegriff(v: unknown): Begriff | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const ein = typeof o.ein === 'string' ? o.ein.normalize('NFC').trim() : '';
	const mehr = typeof o.mehr === 'string' ? o.mehr.normalize('NFC').trim() : '';
	const genus = o.genus;
	if (!validWort(ein) || !validWort(mehr)) return null;
	if (typeof genus !== 'string' || !(GENERA as readonly string[]).includes(genus)) return null;
	return { ein, mehr, genus: genus as Genus };
}

/** Wort für den Stichtag eines Projekts; '' bei leer, null bei ungültig */
export function parseDatumWort(v: unknown): string | null {
	const s = typeof v === 'string' ? v.normalize('NFC').trim() : '';
	return s === '' || validWort(s) ? s : null;
}
/** Wort für den Stichtag, Vorgabe „Beginn“ */
export const datumWort = (b: Begriff) => b.datum || 'Beginn';

/**
 * Gespeicherte Begriffe eines Bereichs (JSON) und der globale Projektbegriff,
 * ungültige oder fehlende Einträge fallen auf die Vorgabe zurück.
 */
export function begriffe(bereich: unknown, projekt?: unknown): Begriffe {
	const b = bereich && typeof bereich === 'object' ? (bereich as Record<string, unknown>) : {};
	const r = { ...STANDARD };
	for (const k of BEREICHS_BEGRIFFE) {
		const p = Object.hasOwn(b, k) ? parseBegriff(b[k]) : null;
		if (p) r[k] = p;
	}
	const p = parseBegriff(projekt);
	if (p) r.projekt = p;
	const datum = parseDatumWort((projekt as { datum?: unknown } | null)?.datum);
	if (datum) r.projekt = { ...r.projekt, datum };
	return r;
}

type Kasus = 'nom' | 'akk' | 'dat';
const ARTIKEL: Record<Kasus, Record<Genus, string>> = {
	nom: { m: 'der', f: 'die', n: 'das' },
	akk: { m: 'den', f: 'die', n: 'das' },
	dat: { m: 'dem', f: 'der', n: 'dem' }
};
const EIN: Record<Kasus, Record<Genus, string>> = {
	nom: { m: 'ein', f: 'eine', n: 'ein' },
	akk: { m: 'einen', f: 'eine', n: 'ein' },
	dat: { m: 'einem', f: 'einer', n: 'einem' }
};

/** „das Teil“, „den Träger“ … */
export const der = (b: Begriff, k: Kasus = 'nom') => `${ARTIKEL[k][b.genus]} ${b.ein}`;
/** „ein Teil“, „einen Träger“ … */
export const ein = (b: Begriff, k: Kasus = 'nom') => `${EIN[k][b.genus]} ${b.ein}`;
/** „kein Teil“, „keinen Träger“ … */
export const kein = (b: Begriff, k: Kasus = 'nom') => `k${EIN[k][b.genus]} ${b.ein}`;
/** Erster Buchstabe groß (Satzanfang): „Der Träger …“ */
export const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** „Dieses Teil“, „Dieser Träger“, „Diese Liste“ (Satzanfang) */
export const dies = (b: Begriff) => `Dies${{ m: 'er', f: 'e', n: 'es' }[b.genus]} ${b.ein}`;
/** Adjektiv ohne Artikel: „Neues Teil“, „Neuer Träger“, „Neue Liste“ */
export const neu = (b: Begriff, wort = 'Neu') =>
	`${wort}${{ m: 'er', f: 'e', n: 'es' }[b.genus]} ${b.ein}`;
/** Mehrzahl im Dativ: „mit Trägern“, „mit Teilen“, aber „mit Kisten“ (endet schon auf -n oder -s) */
export const mehrDativ = (b: Begriff) => (/[ns]$/.test(b.mehr) ? b.mehr : `${b.mehr}n`);
/** Einzahl oder Mehrzahl mit Zahl: „1 Teil“, „3 Teile“ */
export const anzahl = (n: number, b: Begriff) => `${n} ${n === 1 ? b.ein : b.mehr}`;
