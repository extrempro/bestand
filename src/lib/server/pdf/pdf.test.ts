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
			{ text: 'Feld Ü', note: 'Fläche 1' },
			// zu lang für eine Zeile: gekürzt, keine weitere Seite
			{ text: 'TA-0001', note: 'WWWWWWWW, '.repeat(20) + 'Art' }
		];
		for (const format of ['gross', 'klein'] as const) {
			const pdf = await labelsPdf(labels, format);
			const text = pdf.toString('latin1');
			expect(text.startsWith('%PDF-')).toBe(true);
			expect(text.match(/\/Type \/Page\b/g)).toHaveLength(3);
			expect(text).not.toMatch(/\/Author/);
		}
	});
});

describe('Etiketten: Nachprüfung 1b-3', () => {
	it('Format nur aus eigenen Schlüsseln (P2)', async () => {
		const { isLabelFormat } = await import('../../etiketten.ts');
		expect(isLabelFormat('gross')).toBe(true);
		for (const v of ['__proto__', 'toString', 'constructor', 'hasOwnProperty']) {
			expect(isLabelFormat(v), v).toBe(false);
		}
	});

	it('je Person ein Auftrag; abgebrochene Aufträge geben den Platz frei (P1)', async () => {
		const { BusyError, renderLabels } = await import('./index.ts');
		const labels = Array.from({ length: 200 }, (_, i) => ({ text: `T-${i}`, note: '' }));
		const erster = renderLabels('p1', labels, 'klein');
		await expect(renderLabels('p1', labels, 'klein')).rejects.toBeInstanceOf(BusyError);
		const ab = new AbortController();
		const zweiter = renderLabels('p2', labels, 'klein', ab.signal);
		ab.abort();
		await expect(zweiter).rejects.toThrow('abgebrochen');
		const pdf = await erster;
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		// Platz wieder frei
		const dritter = await renderLabels('p2', labels.slice(0, 2), 'gross');
		expect(dritter.subarray(0, 5).toString()).toBe('%PDF-');
	}, 30_000);
});
