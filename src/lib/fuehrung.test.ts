import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STANDARD } from './begriffe.ts';
import { stationen } from './fuehrung.ts';

const layout = readFileSync('src/routes/(app)/+layout.svelte', 'utf8');
/** Ziele im Layout: feste data-fuehrung-Werte und die Kennungen der Menüeinträge (data-fuehrung={e.id}) */
const ziele = new Set([
	...[...layout.matchAll(/data-fuehrung="([a-z-]+)"/g)].map((m) => m[1]),
	...(layout.includes('data-fuehrung={e.id}')
		? [...layout.matchAll(/\bid: '([a-z-]+)'/g)].map((m) => m[1])
		: [])
]);

describe('Führung', () => {
	const liste = stationen(STANDARD);
	it('eindeutige Stationen mit Titel und Text', () => {
		const ids = liste.map((s) => s.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const s of liste) {
			expect(s.titel.trim()).not.toBe('');
			expect(s.text.length).toBeLessThanOrEqual(220);
		}
	});
	it('jede Station zeigt auf etwas, das es im Layout gibt', () => {
		expect(ziele.size).toBeGreaterThan(5);
		for (const s of liste)
			for (const z of s.ziel ?? []) expect(ziele, `${s.id} → ${z}`).toContain(z);
	});
	it('beginnt ohne Ziel und endet am Konto-Menü', () => {
		expect(liste[0].ziel).toBeUndefined();
		expect(liste.at(-1)?.ziel).toEqual(['konto']);
	});
});
