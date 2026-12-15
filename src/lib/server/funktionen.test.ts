import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { featuresOf } from '../bereich.ts';
import { featureForRoute, GATED_PREFIXES } from './funktionen.ts';

describe('Profile schalten Funktionen (Spec Kap. 6.10)', () => {
	it('Träger schaltet Träger, Transporte und Zoll ein; Textil, Pflege und leer nicht', () => {
		expect(featuresOf(['carrier'])).toEqual({ carriers: true, transports: true, customs: true });
		for (const p of [[], ['textile'], ['care'], ['textile', 'care'], ['unbekannt'], ['__proto__']])
			expect(featuresOf(p)).toEqual({ carriers: false, transports: false, customs: false });
		expect(featuresOf(['textile', 'carrier']).carriers).toBe(true);
	});

	it('Routen: nur die Träger-Seiten sind gesperrt, Präfix nur an Pfadgrenzen', () => {
		expect(featureForRoute('/(app)/bereich/[slug]/traeger/[id]')).toBe('carriers');
		expect(featureForRoute('/(app)/bereich/[slug]/auslastung')).toBe('carriers');
		expect(featureForRoute('/(app)/bereich/[slug]/transporte/neu')).toBe('transports');
		expect(featureForRoute('/(app)/bereich/[slug]/stapler/[auftrag]')).toBe('transports');
		expect(featureForRoute('/(app)/bereich/[slug]/traegerx')).toBeNull();
		for (const r of [
			'/(app)/bereich/[slug]/teile',
			'/(app)/bereich/[slug]/merklisten/[id]/beleg',
			null
		])
			expect(featureForRoute(r)).toBeNull();
	});

	it('jede Server-Datei unter gesperrten Seiten prüft über areaFor', () => {
		const root = join(process.cwd(), 'src/routes');
		const files: string[] = [];
		const walk = (d: string) => {
			for (const n of readdirSync(d)) {
				const p = join(d, n);
				if (statSync(p).isDirectory()) walk(p);
				else if (/^\+(page|layout)?\.?server\.ts$|^\+server\.ts$/.test(n)) files.push(p);
			}
		};
		for (const prefix of GATED_PREFIXES) walk(join(root, prefix));
		expect(files.length).toBeGreaterThan(5);
		for (const f of files) expect(readFileSync(f, 'utf8'), f).toContain('areaFor(');
	});
});
