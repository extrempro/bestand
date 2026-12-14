import { describe, expect, it } from 'vitest';
import { barcodeable, labelCode } from '../../etiketten.ts';
import { labelsPdf } from './pdf.ts';

describe('Etiketten', () => {
	it('Code ohne Leerraum; Barcode nur mit druckbarem ASCII', () => {
		expect(labelCode('07 B 03')).toBe('07B03');
		expect(barcodeable('07B03')).toBe(true);
		expect(barcodeable('FeldÜ')).toBe(false);
		expect(barcodeable('')).toBe(false);
	});

	it('PDF mit einer Seite je Etikett in beiden Formaten, auch mit Umlauten', async () => {
		const labels = [
			{ text: '07 B 03', note: 'Block 1' },
			{ text: 'Feld Ü', note: 'Fläche 1' }
		];
		for (const format of ['gross', 'klein'] as const) {
			const pdf = await labelsPdf(labels, format);
			const text = pdf.toString('latin1');
			expect(text.startsWith('%PDF-')).toBe(true);
			expect(text.match(/\/Type \/Page\b/g)).toHaveLength(2);
			expect(text).not.toMatch(/\/Author/);
		}
	});
});
