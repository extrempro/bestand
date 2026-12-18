/** Darstellung der Oberfläche je Person (im Konto gespeichert, vom Server in die Seite geschrieben). */
export const DARSTELLUNGEN = ['auto', 'hell', 'dunkel'] as const;
export type Darstellung = (typeof DARSTELLUNGEN)[number];

export const DARSTELLUNG_LABELS: Record<Darstellung, string> = {
	auto: 'Automatisch',
	hell: 'Hell',
	dunkel: 'Dunkel'
};

export function istDarstellung(v: unknown): v is Darstellung {
	return typeof v === 'string' && (DARSTELLUNGEN as readonly string[]).includes(v);
}

/** Wert aus der Datenbank oder einem Formular; Unbekanntes gilt als „auto“. */
export function darstellung(v: unknown): Darstellung {
	return istDarstellung(v) ? v : 'auto';
}

/** Farbe der Browserleiste je Darstellung (wie in app.html) */
const THEME_HELL = '#2d5b9a';
const THEME_DUNKEL = '#151b22';

/**
 * Setzt die Darstellung in das ausgelieferte HTML: `data-darstellung` am `<html>` und die
 * passende Farbe der Browserleiste. Bei „auto“ bleibt app.html unverändert.
 */
export function inSeite(html: string, d: Darstellung): string {
	if (d === 'auto') return html;
	const farbe = d === 'hell' ? THEME_HELL : THEME_DUNKEL;
	return html
		.replace('<html lang="de" data-darstellung="auto">', `<html lang="de" data-darstellung="${d}">`)
		.replace(
			'<meta name="color-scheme" content="light dark" />',
			`<meta name="color-scheme" content="${d === 'hell' ? 'light' : 'dark'}" />`
		)
		.replace(
			/<meta name="theme-color" content="[^"]*" media="\(prefers-color-scheme: light\)" \/>\s*<meta name="theme-color" content="[^"]*" media="\(prefers-color-scheme: dark\)" \/>/,
			`<meta name="theme-color" content="${farbe}" />`
		);
}
