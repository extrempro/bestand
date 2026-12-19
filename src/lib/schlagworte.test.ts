import { describe, expect, it } from 'vitest';
import { haeufige, passende } from './schlagworte.ts';

const alle = [
	{ id: '1', label: 'Holzoptik', uses: 34 },
	{ id: '2', label: 'hoch', uses: 12 },
	{ id: '3', label: 'Wohnen Holz', uses: 3 },
	{ id: '4', label: 'alt-Holz', uses: 50 },
	{ id: '5', label: 'Außen', uses: 0 },
	{ id: '6', label: 'Brokat', uses: 2 }
];

describe('Schlagworte', () => {
	it('Anfang vor Wortanfang vor enthalten, dann Häufigkeit', () => {
		expect(passende(alle, 'ho', new Set()).map((s) => s.id)).toEqual(['1', '2', '4', '3']);
		expect(passende(alle, 'olz', new Set()).map((s) => s.id)).toEqual(['4', '1', '3']);
	});
	it('ohne Akzente, Groß-/Kleinschreibung, Bindestrich und Leerzeichen', () => {
		expect(passende(alle, 'AUSSEN', new Set()).map((s) => s.id)).toEqual(['5']);
		expect(passende(alle, 'auß', new Set()).map((s) => s.id)).toEqual(['5']);
		expect(passende(alle, 'altholz', new Set()).map((s) => s.id)).toEqual(['4']);
		expect(passende(alle, 'holz-optik', new Set()).map((s) => s.id)).toEqual(['1']);
	});
	it('gewählte nicht, leere Eingabe nichts, Höchstzahl', () => {
		expect(passende(alle, 'ho', new Set(['1'])).map((s) => s.id)).toEqual(['2', '4', '3']);
		expect(passende(alle, '  ', new Set())).toEqual([]);
		expect(passende(alle, 'o', new Set(), 2)).toHaveLength(2);
	});
	it('häufige: nach Verwendung, ohne ungenutzte und gewählte', () => {
		expect(haeufige(alle, new Set(['4'])).map((s) => s.id)).toEqual(['1', '2', '3', '6']);
		expect(haeufige(alle, new Set(), 2).map((s) => s.id)).toEqual(['4', '1']);
	});
});
