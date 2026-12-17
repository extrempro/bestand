import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEUIGKEITEN } from './neuigkeiten.ts';
import { NEUESTE } from './neuigkeiten-stand.ts';

const teile = (v: string) => v.split('.').map(Number);
const vergleich = (a: string, b: string) => {
	const [x, y] = [teile(a), teile(b)];
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
	return 0;
};
const changelog = readFileSync('CHANGELOG.md', 'utf8');
const paket = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

describe('Neuigkeiten', () => {
	it('neueste zuerst, nicht neuer als die App, jede Version im CHANGELOG', () => {
		expect(NEUIGKEITEN.length).toBeGreaterThan(0);
		expect(NEUESTE).toBe(NEUIGKEITEN[0].version);
		expect(vergleich(NEUIGKEITEN[0].version, paket.version)).toBeLessThanOrEqual(0);
		for (let i = 0; i < NEUIGKEITEN.length; i++) {
			const n = NEUIGKEITEN[i];
			expect(n.version).toMatch(/^\d+\.\d+\.\d+$/);
			expect(n.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			expect(changelog).toContain(`## [${n.version}] – ${n.datum}`);
			if (i > 0) expect(vergleich(NEUIGKEITEN[i - 1].version, n.version)).toBeGreaterThan(0);
		}
	});

	it('jede Version hat Inhalt', () => {
		for (const n of NEUIGKEITEN) {
			expect(n.kurz.trim()).not.toBe('');
			expect(n.abschnitte.length).toBeGreaterThan(0);
			const bereiche = n.abschnitte.map((a) => a.bereich);
			// keine einstellbaren Begriffe: die benennt jeder Bereich selbst
			const text = [n.kurz, ...n.abschnitte.flatMap((a) => [a.bereich, ...a.eintraege])].join(' ');
			expect(text).not.toMatch(/Teil(e|en)?\b|Träger|Änderungsschein|Projekt/);
			expect(new Set(bereiche).size).toBe(bereiche.length);
			for (const a of n.abschnitte) {
				expect(a.eintraege.length).toBeGreaterThan(0);
				for (const e of a.eintraege) expect(e.trim()).not.toBe('');
			}
		}
	});

	it('Bilder: WebP, vorhanden, höchstens 150 KB, mit Alternativtext', () => {
		for (const n of NEUIGKEITEN)
			for (const a of n.abschnitte)
				for (const b of a.bilder ?? []) {
					expect(b.datei).toMatch(/^[a-z0-9.-]+\.webp$/);
					const pfad = `static/neuigkeiten/${b.datei}`;
					expect(existsSync(pfad), pfad).toBe(true);
					expect(statSync(pfad).size).toBeLessThanOrEqual(150 * 1024);
					expect(b.alt.trim().length).toBeGreaterThan(10);
				}
	});

	it('static/ enthält keine Dateien mit Punkt am Anfang (Service Worker könnte sie nicht laden)', () => {
		const suche = (dir: string): string[] =>
			readdirSync(dir).flatMap((name) => {
				const pfad = `${dir}/${name}`;
				if (name.startsWith('.')) return [pfad];
				return statSync(pfad).isDirectory() ? suche(pfad) : [];
			});
		expect(suche('static')).toEqual([]);
	});
});
