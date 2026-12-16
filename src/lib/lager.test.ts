import { describe, expect, it } from 'vitest';
import {
	checkScheme,
	cleanLabel,
	searchKey,
	slotLabel,
	validLookup,
	type NumberScheme
} from './lager.ts';

const reihe: NumberScheme = {
	rows: 12,
	levels: 3,
	places: 6,
	steps: [
		{ part: 'row', style: 'number', digits: 2 },
		{ part: 'level', style: 'letter', digits: 1 },
		{ part: 'place', style: 'number', digits: 2 }
	],
	separator: ' ',
	prefix: '',
	levelFromBottom: true
};

describe('Nummernschema aus Bausteinen', () => {
	it('Reihe Ebene Platz mit Leerzeichen, unterste Ebene A', () => {
		expect(slotLabel(reihe, 7, 2, 3)).toBe('07 B 03');
		expect(slotLabel(reihe, 12, 3, 6)).toBe('12 C 06');
	});
	it('Ebene von oben gezählt', () => {
		expect(slotLabel({ ...reihe, levelFromBottom: false }, 7, 3, 3)).toBe('07 A 03');
	});
	it('Zahl und Buchstabe ohne Trennzeichen (z. B. „2B“)', () => {
		const s: NumberScheme = {
			...reihe,
			rows: 1,
			levels: 2,
			places: 8,
			steps: [
				{ part: 'place', style: 'number', digits: 1 },
				{ part: 'level', style: 'letter', digits: 1 }
			],
			separator: ''
		};
		expect(checkScheme(s)).toEqual([]);
		expect(slotLabel(s, 1, 2, 2)).toBe('2B');
	});
	it('Vorsilbe und Bindestrich', () => {
		expect(slotLabel({ ...reihe, prefix: 'A', separator: '-' }, 1, 1, 1)).toBe('A01-A-01');
	});
	it('prüft Grenzen und fehlende Bausteine', () => {
		expect(checkScheme({ ...reihe, rows: 0 })).not.toEqual([]);
		expect(checkScheme({ ...reihe, rows: 99, levels: 26, places: 99 })).toContain(
			'Höchstens 2000 Fächer je Lagerblock.'
		);
		expect(checkScheme({ ...reihe, steps: reihe.steps.slice(0, 2) }).join()).toMatch(/Platz/);
		expect(checkScheme({ ...reihe, prefix: '<b>' }).join()).toMatch(/Vorsilbe/);
		expect(
			checkScheme({
				...reihe,
				steps: [...reihe.steps, { part: 'row', style: 'number', digits: 2 }]
			}).join()
		).toMatch(/nur einmal/);
	});
});

describe('Suchschlüssel', () => {
	it.each([
		['07 B 03', '7B3'],
		['7b3', '7B3'],
		['7-B-3', '7B3'],
		['  07  b  03 ', '7B3'],
		['2B', '2B'],
		['01 B 02', '1B2'],
		['Feld 1', 'FELD1'],
		['WG-0104', 'WG104'],
		['<script>', 'SCRIPT'],
		['Café 1', 'CAFÉ1'],
		['Caf 1', 'CAF1'],
		['9007199254740993', '9007199254740993'],
		['000', '0'],
		['\u202e1-GW', '1GW'],
		['WG\u200b-1', 'WG1']
	])('%s → %s', (a, b) => expect(searchKey(a)).toBe(b));
	it('Bezeichnungen ohne unsichtbare Zeichen', () => {
		expect(cleanLabel('\u202e1-GW')).toBe('1-GW');
		expect(cleanLabel('Behälter\u200b groß')).toBe('Behälter groß');
		// Nachprüfung 1b-2 (P2): unsichtbare Zeichen anderer Kategorien
		for (const z of ['\u034f', '\u3164', '\uffa0', '\u2800', '\u115f']) {
			expect(cleanLabel(`Tag 1${z}`)).toBe('Tag 1');
		}
		expect(cleanLabel('\u0347\u0347Tag')).toBe('Tag');
		expect(cleanLabel('Café')).toBe('Café');
		expect(cleanLabel('Bereich\u0000B')).toBe('Bereich B');
		expect(cleanLabel('  a \u0007 b  ')).toBe('a b');
	});
	it('Eingaben werden auf Länge und Zeichen geprüft', () => {
		expect(validLookup('07 B 03')).toBe(true);
		expect(validLookup('x'.repeat(41))).toBe(false);
		expect(validLookup("1'; drop")).toBe(false);
		expect(validLookup('')).toBe(false);
	});
});
