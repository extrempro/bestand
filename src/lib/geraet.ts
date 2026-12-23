/** Angaben im Speicher des Browsers, die nach dem Abmelden weg sollen (geteilte Geräte). */

/** Je Bereich die zuletzt beim Erfassen genutzten Orte */
export const ORTE_SCHLUESSEL = 'bestand-zuletzt-ort:';

/** Zuletzt genutzte Orte aller Bereiche löschen; ohne Speicher (z. B. gesperrt) passiert nichts. */
export function orteVergessen(speicher: () => Storage = () => localStorage): void {
	try {
		const s = speicher();
		const alle = Array.from({ length: s.length }, (_, i) => s.key(i));
		for (const k of alle) if (k?.startsWith(ORTE_SCHLUESSEL)) s.removeItem(k);
	} catch {
		/* ohne Speicher: nichts zu löschen */
	}
}
