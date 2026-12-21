import { describe, expect, it } from 'vitest';
import { verzeichnisSuchtext } from './entra.ts';

describe('Suchtext für das Verzeichnis (0.60.0)', () => {
	it('3 bis 60 Zeichen aus Buchstaben, Ziffern und wenigen Zeichen', () => {
		expect(verzeichnisSuchtext('  Ina   Bei ')).toBe('Ina Bei');
		expect(verzeichnisSuchtext('ina.beispiel@example.com')).toBe('ina.beispiel@example.com');
		expect(verzeichnisSuchtext("O'Neil-Müller")).toBe("O'Neil-Müller");
		expect(verzeichnisSuchtext('ab')).toBeNull();
		expect(verzeichnisSuchtext('x'.repeat(61))).toBeNull();
	});
	it('nichts, was die Graph-Suche ändern könnte', () => {
		for (const bad of ['ina" OR "mail:', 'a\\b c', 'a&b=c', 'a#b c', 'a$filter', 'a(b)c', 'a*b'])
			expect(verzeichnisSuchtext(bad), bad).toBeNull();
	});
});
