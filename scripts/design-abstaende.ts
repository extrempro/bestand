/**
 * Abstände nur aus der Skala (docs/design.md, Grundsätze): margin, padding, gap und inset
 * über `var(--abstand-*)`. Erlaubt ohne Variable: 0, auto, 1px/-1px (Rahmenkorrektur),
 * Prozentwerte, calc() mit Variablen und Stellen mit Kommentar `abstand: <Grund>` in derselben
 * Zeile oder der Zeile darüber.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WURZEL = new URL('../', import.meta.url).pathname;
const EIGENSCHAFT =
	/^\s*(margin|padding|gap|row-gap|column-gap|inset)(-(top|right|bottom|left|block|inline)(-(start|end))?)?\s*:\s*([^;{}]+);/;

function dateien(dir: string): string[] {
	const aus: string[] = [];
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) aus.push(...dateien(p));
		else if (p.endsWith('.svelte') || p.endsWith('.css')) aus.push(p);
	}
	return aus;
}

/** Abstands-Variablen, die app.css wirklich definiert */
export const SKALA = new Set(
	[...readFileSync(join(WURZEL, 'src/app.css'), 'utf8').matchAll(/(--abstand-[0-9]+)\s*:/g)].map(
		(m) => m[1]
	)
);

/** Ein einzelner Wert ist erlaubt */
export function wertErlaubt(w: string): boolean {
	const t = w.trim();
	// nur definierte Abstands-Variablen (eine Ersatzangabe verdeckt sonst einen Tippfehler)
	for (const m of t.matchAll(/var\((--abstand-[0-9]+)/g)) if (!SKALA.has(m[1])) return false;
	if (/^var\(--abstand-[0-9]+, [^)]+\)$/.test(t)) return true;
	if (/^env\(safe-area-inset-[a-z]+\)$/.test(t)) return true;
	if (/^(0|auto|inherit|initial|unset|-?1px|0px|0rem)$/.test(t)) return true;
	if (/^-?[0-9.]+%$/.test(t)) return true;
	if (/^-?var\(--abstand-[0-9]+\)$/.test(t)) return true;
	if (/^calc\(/.test(t))
		return /var\(--abstand-/.test(t) && !/[0-9.]+(px|rem|em)/.test(t.replace(/var\([^)]*\)/g, ''));
	if (/^max\(var\(--abstand-[0-9]+\), env\([a-z-]+\)\)$/.test(t)) return true;
	if (/^max\(var\(--abstand-[0-9]+\), env\([a-z-]+\)\)$/.test(t)) return true;
	if (/^var\(--[a-z-]+\)$/.test(t)) return true; // eigene Variablen (z. B. --ziel) prüft ihre Definition
	return false;
}

/** Werte einer Deklaration aufteilen (ohne Leerzeichen in Klammern zu trennen) */
export function werte(v: string): string[] {
	const aus: string[] = [];
	let tiefe = 0;
	let akt = '';
	for (const c of v.replace(/!important/, '').trim()) {
		if (c === '(') tiefe++;
		if (c === ')') tiefe--;
		if (c === ' ' && tiefe === 0) {
			if (akt) aus.push(akt);
			akt = '';
		} else akt += c;
	}
	if (akt) aus.push(akt);
	return aus;
}

export function funde(): string[] {
	const aus: string[] = [];
	for (const datei of dateien(join(WURZEL, 'src'))) {
		const text = readFileSync(datei, 'utf8');
		// in .svelte nur der Stilblock
		const start = datei.endsWith('.svelte') ? text.indexOf('<style') : 0;
		if (start < 0) continue;
		const zeilen = text.split('\n');
		const ab = text.slice(0, start).split('\n').length - 1;
		for (let i = ab; i < zeilen.length; i++) {
			const m = EIGENSCHAFT.exec(zeilen[i]);
			if (!m) continue;
			const grund = /abstand:/.test(zeilen[i]) || /abstand:/.test(zeilen[i - 1] ?? '');
			if (grund) continue;
			const falsch = werte(m[6]).filter((w) => !wertErlaubt(w));
			if (falsch.length) aus.push(`${relative(WURZEL, datei)}:${i + 1}  ${zeilen[i].trim()}`);
		}
	}
	return aus;
}

/**
 * CSS-Variablen, die verwendet, aber nirgends definiert werden – ohne Ersatzwert und ohne
 * Setzen über `style:--name` oder `setProperty`. Solche Angaben greifen still nicht.
 */
export function unbekannteVariablen(): string[] {
	const alle = dateien(join(WURZEL, 'src'));
	const ts = (d: string): string[] =>
		readdirSync(d).flatMap((n) => {
			const p = join(d, n);
			return statSync(p).isDirectory() ? ts(p) : p.endsWith('.ts') ? [p] : [];
		});
	const texte = [...alle, ...ts(join(WURZEL, 'src'))].map(
		(d) => [d, readFileSync(d, 'utf8')] as const
	);
	const definiert = new Set<string>();
	for (const [, t] of texte) {
		for (const m of t.matchAll(/(--[a-z][a-z0-9-]*)\s*:/g)) definiert.add(m[1]);
		for (const m of t.matchAll(/style:(--[a-z][a-z0-9-]*)/g)) definiert.add(m[1]);
		for (const m of t.matchAll(/setProperty\(\s*'(--[a-z][a-z0-9-]*)'/g)) definiert.add(m[1]);
	}
	const aus: string[] = [];
	for (const [d, t] of texte)
		for (const m of t.matchAll(/var\((--[a-z][a-z0-9-]*)\s*([,)])/g))
			if (!definiert.has(m[1]) && m[2] === ')')
				aus.push(`${relative(WURZEL, d)}:${t.slice(0, m.index).split('\n').length}  ${m[1]}`);
	return [...new Set(aus)];
}

// direkt aufgerufen: Liste ausgeben (node scripts/design-abstaende.ts)
if (import.meta.url === `file://${process.argv[1]}`)
	console.log([...funde(), '', 'Unbekannte Variablen:', ...unbekannteVariablen()].join('\n'));
