import { describe, expect, it } from 'vitest';
import { csvCell, csvFilename, toCsv } from './csv.ts';

describe('CSV', () => {
	it('entschärft Formeln am Zellanfang', () => {
		for (const s of ['=1+1', '+49', '-2', '@SUM(A1)', '\tx', '\r=1'])
			expect(csvCell(s).replace(/^"/, '').startsWith("'"), s).toBe(true);
		expect(csvCell('=HYPERLINK("https://example.com")')).toBe(
			'"\'=HYPERLINK(""https://example.com"")"'
		);
		expect(csvCell('a=b')).toBe('a=b');
	});

	it('Zahlen mit Komma, negative Zahlen bleiben Zahlen', () => {
		expect(csvCell(12.5)).toBe('12,5');
		expect(csvCell(-3)).toBe('-3');
		expect(csvCell(null)).toBe('');
		expect(csvCell(undefined)).toBe('');
	});

	it('quotet Trennzeichen, Anführungszeichen, Zeilenumbrüche und Rand-Leerraum', () => {
		expect(csvCell('a;b')).toBe('"a;b"');
		expect(csvCell('sagt "hallo"')).toBe('"sagt ""hallo"""');
		expect(csvCell('Zeile 1\nZeile 2')).toBe('"Zeile 1\nZeile 2"');
		expect(csvCell(' x')).toBe('" x"');
	});

	it('entfernt Steuerzeichen', () => {
		expect(csvCell('a\u0000b\u001bc\u007f')).toBe('abc');
	});

	it('Datei mit BOM, Semikolon und CRLF', () => {
		const csv = toCsv(
			['A', 'B'],
			[
				['x', 1],
				[null, 'y;z']
			]
		);
		expect(csv).toBe('\ufeffA;B\r\nx;1\r\n;"y;z"\r\n');
	});

	it('Dateiname nur aus sicheren Zeichen', () => {
		expect(csvFilename('teile', 'bereich-a', new Date('2026-12-14T23:30:00Z'))).toBe(
			'teile-bereich-a-2026-12-15.csv'
		);
		expect(csvFilename('teile', 'a"b/c')).toMatch(/^teile-a_b_c-\d{4}-\d\d-\d\d\.csv$/);
	});
});
