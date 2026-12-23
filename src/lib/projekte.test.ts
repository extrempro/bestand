import { describe, expect, it } from 'vitest';
import { formatTag, parseKuerzel, parseTag, projektName } from './projekte.ts';

describe('Kürzel und Datum', () => {
	it('Kürzel: Buchstaben und Ziffern, groß geschrieben', () => {
		expect(parseKuerzel(' ab 2 ')).toBe('AB2');
		expect(parseKuerzel('')).toBe('');
		for (const v of ['AB-2', 'ABCDEFGHI', 'A%', '<b>', 'ß?', 'A\u0000'])
			expect(parseKuerzel(v), v).toBeNull();
	});
	it('Datum: nur echte Tage', () => {
		expect(parseTag('2026-02-28')).toBe('2026-02-28');
		expect(parseTag(' ')).toBe('');
		for (const v of ['2026-02-30', '2026-13-01', '1.2.2026', '0001-01-01', '2026-02-28T00:00'])
			expect(parseTag(v), v).toBeNull();
		expect(formatTag('2026-12-24')).toBe('24.12.2026');
	});
	it('Name mit und ohne Kürzel', () => {
		expect(projektName({ title: 'Projekt A', code: 'AB' })).toBe('AB · Projekt A');
		expect(projektName({ title: 'Projekt A', code: null })).toBe('Projekt A');
	});
});
