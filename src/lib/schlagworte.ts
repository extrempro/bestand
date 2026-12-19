/**
 * Schlagworte beim Erfassen (docs/design.md, Formulare): Suche mit Vorschlägen.
 * Reine Logik, im Browser und in Tests genutzt.
 */
export interface Schlagwort {
	id: string;
	label: string;
	/** Zahl der Teile mit diesem Schlagwort (ohne ausgesonderte) */
	uses: number;
}

/** Höchstzahl je Teil (wie die Datenbank, item_tags) */
export const MAX_SCHLAGWORTE = 20;

const norm = (s: string) =>
	s
		.toLocaleLowerCase('de-DE')
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.replace(/ß/g, 'ss')
		.replace(/[\s\-_.]+/g, '');

/**
 * Passende Schlagworte zur Eingabe: Anfang vor Wortanfang vor enthalten,
 * dann nach Häufigkeit und Name; gewählte nicht.
 */
export function passende(
	alle: readonly Schlagwort[],
	eingabe: string,
	gewaehlt: ReadonlySet<string>,
	max = 8
): Schlagwort[] {
	const q = norm(eingabe);
	if (!q) return [];
	const rang = (s: Schlagwort) => {
		const l = norm(s.label);
		if (l.startsWith(q)) return 0;
		if (
			s.label
				.toLocaleLowerCase('de-DE')
				.split(/[\s\-_.]+/)
				.some((w) => norm(w).startsWith(q))
		)
			return 1;
		return l.includes(q) ? 2 : 3;
	};
	return alle
		.filter((s) => !gewaehlt.has(s.id))
		.map((s) => ({ s, r: rang(s) }))
		.filter((x) => x.r < 3)
		.sort((a, b) => a.r - b.r || b.s.uses - a.s.uses || a.s.label.localeCompare(b.s.label, 'de-DE'))
		.slice(0, max)
		.map((x) => x.s);
}

/** Häufig genutzte, noch nicht gewählte (nur mit mindestens einer Verwendung) */
export function haeufige(
	alle: readonly Schlagwort[],
	gewaehlt: ReadonlySet<string>,
	max = 6
): Schlagwort[] {
	return alle
		.filter((s) => s.uses > 0 && !gewaehlt.has(s.id))
		.sort((a, b) => b.uses - a.uses || a.label.localeCompare(b.label, 'de-DE'))
		.slice(0, max);
}
