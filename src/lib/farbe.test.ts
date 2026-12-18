import { describe, expect, it } from 'vitest';
import {
	akzentAus,
	akzentCss,
	FLAECHEN,
	hexOderNull,
	kennfarbeAus,
	kontrast,
	pruefeAkzent,
	pruefeKennfarbe,
	TEXTFLAECHEN
} from './farbe.ts';

describe('Farben für das Branding', () => {
	it('nimmt nur #rrggbb an', () => {
		expect(hexOderNull('#2D5B9A')).toBe('#2d5b9a');
		for (const v of ['2d5b9a', '#fff', 'red', '#2d5b9a;}', 'url(x)', '#gggggg', null, 5]) {
			expect(hexOderNull(v)).toBeNull();
		}
	});

	it('rechnet Kontraste nach WCAG', () => {
		expect(kontrast('#000000', '#ffffff')).toBe(21);
		expect(kontrast('#2d5b9a', '#ffffff')).toBeCloseTo(6.83, 1);
	});

	it('leitet aus einer zu hellen Farbe einen Akzent mit 4,5 : 1 ab', () => {
		expect(pruefeAkzent('#e55f22').ok).toBe(false);
		const a = akzentAus('#e55f22')!;
		for (const f of FLAECHEN.hell) expect(kontrast(a.hell, f)).toBeGreaterThanOrEqual(4.5);
		for (const f of FLAECHEN.dunkel) expect(kontrast(a.dunkel, f)).toBeGreaterThanOrEqual(4.5);
		expect(kontrast(a.pilleTextHell, a.pilleHell)).toBeGreaterThanOrEqual(4.5);
		expect(kontrast(a.pilleTextDunkel, a.pilleDunkel)).toBeGreaterThanOrEqual(4.5);
		// eine schon passende Farbe bleibt, wie sie ist
		expect(akzentAus('#2d5b9a')!.hell).toBe('#2d5b9a');
	});

	it('Raster: jede Eingabe ergibt 4,5 : 1 auf allen Flächen mit Akzent-Text', () => {
		const stufen = ['00', '33', '66', '99', 'cc', 'ff'];
		for (const r of stufen)
			for (const g of stufen)
				for (const b of stufen) {
					const a = akzentAus(`#${r}${g}${b}`)!;
					for (const f of [...TEXTFLAECHEN.hell, a.pilleHell])
						expect(kontrast(a.hell, f), `${r}${g}${b} hell auf ${f}`).toBeGreaterThanOrEqual(4.5);
					for (const f of [...TEXTFLAECHEN.dunkel, a.pilleDunkel, '#0b0e12'])
						expect(kontrast(a.dunkel, f), `${r}${g}${b} dunkel auf ${f}`).toBeGreaterThanOrEqual(
							4.5
						);
					expect(kontrast('#ffffff', a.hell)).toBeGreaterThanOrEqual(4.5);
				}
	});

	it('Kennfarbe: 3 : 1, sehr helle Farben werden abgedunkelt', () => {
		expect(pruefeKennfarbe('#f0e9c5').ok).toBe(false);
		const k = kennfarbeAus('#f0e9c5')!;
		for (const f of FLAECHEN.hell) expect(kontrast(k.hell, f)).toBeGreaterThanOrEqual(3);
		for (const f of FLAECHEN.dunkel) expect(kontrast(k.dunkel, f)).toBeGreaterThanOrEqual(3);
	});

	it('CSS enthält nur Hex-Werte', () => {
		const css = akzentCss(akzentAus('#8f5ce5')!);
		expect(css).toMatch(/^:root\{[-a-z0-9:;#(),]+\}$/);
	});
});
