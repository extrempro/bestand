/**
 * Farben für das Branding (Akzentfarbe, Kennfarbe je Bereich): Prüfen nach WCAG und
 * Vorschläge ableiten. Nur Hex-Werte „#rrggbb“ – nie freie CSS-Ausdrücke.
 */

export type Rgb = [number, number, number];

const HEX = /^#[0-9a-f]{6}$/;

/** Nur „#rrggbb“ (Kleinbuchstaben nach normalisieren); alles andere ist ungültig. */
export function hexOderNull(v: unknown): string | null {
	if (typeof v !== 'string') return null;
	const h = v.trim().toLowerCase();
	return HEX.test(h) ? h : null;
}

export function rgb(hex: string): Rgb {
	return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

export function hex(c: Rgb): string {
	return `#${c
		.map((x) =>
			Math.round(Math.min(255, Math.max(0, x)))
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
}

function kanal(x: number): number {
	const s = x / 255;
	return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function helligkeit(c: Rgb): number {
	return 0.2126 * kanal(c[0]) + 0.7152 * kanal(c[1]) + 0.0722 * kanal(c[2]);
}

/** Kontrastverhältnis nach WCAG 2.x, auf zwei Stellen gerundet. */
export function kontrast(a: string, b: string): number {
	const la = helligkeit(rgb(a));
	const lb = helligkeit(rgb(b));
	return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
}

/** Mischt a mit b (Anteil p von a). */
export function mischen(a: string, b: string, p: number): string {
	const x = rgb(a);
	const y = rgb(b);
	return hex([0, 1, 2].map((i) => x[i] * p + y[i] * (1 - p)) as Rgb);
}

/**
 * Nächste Farbe in Richtung `ziel` (Schwarz oder Weiß), die gegen alle `gegen` mindestens
 * `min` erreicht; die Farbe selbst, wenn sie schon reicht. Null, wenn nichts reicht.
 */
export function angleichen(
	farbe: string,
	gegen: string[],
	min: number,
	ziel: string
): string | null {
	for (let s = 0; s <= 100; s += 2) {
		const c = s === 0 ? farbe : mischen(ziel, farbe, s / 100);
		if (gegen.every((g) => kontrast(c, g) >= min)) return c;
	}
	return null;
}

/** Flächen der App (wie app.css): Karte und Seite, hell und dunkel. */
export const FLAECHEN = {
	hell: ['#ffffff', '#e9edf2'],
	dunkel: ['#1c2229', '#12171d']
} as const;

/**
 * Alle Flächen, auf denen die Akzentfarbe als Text steht (app.css): Karte, Seite,
 * Kopfzeile von Karten, Zebrazeilen, Feld zweiter Ebene. Die Pillenfläche kommt je Farbe dazu.
 */
export const TEXTFLAECHEN = {
	hell: ['#ffffff', '#e9edf2', '#f6f8fa', '#fafbfc', '#eef0f4'],
	dunkel: ['#1c2229', '#12171d', '#222a33', '#20272f', '#262e37']
} as const;

export interface Akzent {
	/** Text, Links, Knöpfe im hellen Modus (≥ 4,5 : 1 zu Karte und Seite, weiße Schrift darauf ≥ 4,5 : 1) */
	hell: string;
	/** dasselbe im dunklen Modus */
	dunkel: string;
	/** helle Fläche für Pillen und Auswahl */
	pilleHell: string;
	pilleDunkel: string;
	/** Text auf den Pillen */
	pilleTextHell: string;
	pilleTextDunkel: string;
}

/** Werte der gewählten Farbe gegen die Flächen; „ok“ heißt: als Akzent ohne Änderung nutzbar. */
export function pruefeAkzent(farbe: string) {
	const k = {
		karte: kontrast(farbe, FLAECHEN.hell[0]),
		seite: kontrast(farbe, FLAECHEN.hell[1])
	};
	return {
		...k,
		ok: TEXTFLAECHEN.hell.every((f) => kontrast(farbe, f) >= 4.5)
	};
}

/** Leichte Tönung der Fläche mit der Akzentfarbe; so schwach, dass der Akzent darauf 4,5 : 1 hält. */
function pille(akzent: string, flaeche: string, start: number): string {
	for (let p = start; p > 0; p -= 0.02) {
		const c = mischen(akzent, flaeche, p);
		if (kontrast(akzent, c) >= 4.5) return c;
	}
	return flaeche;
}

/** Leitet aus einer Farbe alle Akzentwerte ab; null nur bei ungültiger Eingabe. */
export function akzentAus(farbe: string): Akzent | null {
	const f = hexOderNull(farbe);
	if (!f) return null;
	// Text und Knöpfe: gegen alle Flächen mit Text, dunkel zusätzlich die Schrift auf Knöpfen
	const hell = angleichen(f, [...TEXTFLAECHEN.hell], 4.5, '#000000') ?? '#2d5b9a';
	const dunkel = angleichen(f, [...TEXTFLAECHEN.dunkel, '#0b0e12'], 4.5, '#ffffff') ?? '#8fb2e6';
	// Pillen und Auswahl (--akzent-hell): Tönung, auf der der Akzent selbst lesbar bleibt
	const pilleHell = pille(hell, '#ffffff', 0.1);
	const pilleDunkel = pille(dunkel, '#12171d', 0.18);
	return {
		hell,
		dunkel,
		pilleHell,
		pilleDunkel,
		pilleTextHell: hell,
		pilleTextDunkel: dunkel
	};
}

export interface Kennfarbe {
	hell: string;
	dunkel: string;
}

/** Kennfarbe eines Bereichs: Punkt, Streifen, Rand – mindestens 3 : 1 (WCAG 1.4.11). */
export function pruefeKennfarbe(farbe: string) {
	const k = {
		karte: kontrast(farbe, FLAECHEN.hell[0]),
		seite: kontrast(farbe, FLAECHEN.hell[1])
	};
	return { ...k, ok: k.karte >= 3 && k.seite >= 3 };
}

export function kennfarbeAus(farbe: string): Kennfarbe | null {
	const f = hexOderNull(farbe);
	if (!f) return null;
	return {
		hell: angleichen(f, [...FLAECHEN.hell], 3, '#000000') ?? '#566070',
		dunkel: angleichen(f, [...FLAECHEN.dunkel], 3, '#ffffff') ?? '#a9b3c0'
	};
}

/** CSS für die Akzentfarbe (nur aus geprüften Hex-Werten zusammengesetzt). */
export function akzentCss(a: Akzent): string {
	return (
		`:root{--marke-hell:${a.hell};--marke-dunkel:${a.dunkel};--marke-flaeche:${a.hell};` +
		`--pille-info:light-dark(${a.pilleHell},${a.pilleDunkel});` +
		`--pille-info-text:light-dark(${a.pilleTextHell},${a.pilleTextDunkel});` +
		`--akzent-hell:light-dark(${a.pilleHell},${a.pilleDunkel})}`
	);
}
