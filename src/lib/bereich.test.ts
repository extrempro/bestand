import { describe, expect, it } from 'vitest';
import { choicesToText, itemCode, parseChoices } from './bereich.ts';

describe('Auswahlwerte', () => {
	it('eine je Zeile, ohne Leerzeilen und Steuerzeichen', () => {
		expect(parseChoices('a\n\n b ‮\nc', false)).toEqual({
			choices: [{ label: 'a' }, { label: 'b' }, { label: 'c' }],
			problems: []
		});
	});
	it('Farben mit Farbcode, Doppelte werden gemeldet', () => {
		const r = parseChoices('Dunkelrot #8B0000\nBlau\ndunkelrot', true);
		expect(r.choices).toEqual([{ label: 'Dunkelrot', hex: '#8b0000' }, { label: 'Blau' }]);
		expect(r.problems).toEqual(['„dunkelrot“ kommt doppelt vor.']);
		expect(choicesToText(r.choices)).toBe('Dunkelrot #8b0000\nBlau');
	});
	it('nur Farbcode ohne Namen ist ein Fehler; ungültige Codes werden gemeldet', () => {
		expect(parseChoices('#ffffff', true).problems).toHaveLength(1);
		expect(parseChoices('Rot #ggg', true).problems).toHaveLength(1);
		expect(parseChoices('Rot #ggg', false).choices).toEqual([{ label: 'Rot #ggg' }]);
	});
});

describe('Kennung', () => {
	it('Vorsilbe, Trennzeichen, Stellen', () => {
		expect(itemCode('PD', '-', 4, 1)).toBe('PD-0001');
		expect(itemCode('K', '', 3, 1234)).toBe('K1234');
	});
});

describe('parseChoices – Nachträge', () => {
	it('meldet ungültige Farbcodes und doppelte Werte', () => {
		expect(parseChoices('Blau #zzz', true).problems).toHaveLength(1);
		expect(parseChoices('Rot\nrot', false).problems).toHaveLength(1);
		expect(parseChoices('Rot #FF0000', true).choices).toEqual([{ label: 'Rot', hex: '#ff0000' }]);
	});
});
