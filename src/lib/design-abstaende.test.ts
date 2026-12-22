/** Abstände nur aus der Skala (docs/design.md); Prüfung in scripts/design-abstaende.ts. */
import { describe, expect, it } from 'vitest';
import { funde, unbekannteVariablen, werte, wertErlaubt } from '../../scripts/design-abstaende.ts';

describe('Abstände aus der Skala', () => {
	it('Werte erkennen', () => {
		expect(werte('var(--abstand-2) 10px')).toEqual(['var(--abstand-2)', '10px']);
		expect(wertErlaubt('var(--abstand-4)')).toBe(true);
		expect(wertErlaubt('calc(var(--abstand-4) * -1)')).toBe(true);
		expect(wertErlaubt('calc(var(--abstand-4) + 3px)')).toBe(false);
		expect(wertErlaubt('6px')).toBe(false);
		expect(wertErlaubt('0')).toBe(true);
		expect(wertErlaubt('-1px')).toBe(true);
	});

	it('keine Werte außerhalb der Skala ohne Grund', () => {
		expect(funde()).toEqual([]);
	});

	it('keine unbekannten CSS-Variablen ohne Ersatzwert', () => {
		expect(unbekannteVariablen()).toEqual([]);
	});
});
