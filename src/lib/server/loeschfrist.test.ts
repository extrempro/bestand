import { describe, expect, it } from 'vitest';
import { cutoff, fiscalYearStart, parseFiscalStart } from './loeschfrist.ts';

const iso = (d: Date) => d.toISOString();

describe('Löschfrist: Geschäftsjahr und Stichtag', () => {
	it('Beginn MM-TT; ohne Angabe 1. Januar; ungültige Werte abgelehnt', () => {
		expect(parseFiscalStart(undefined)).toEqual({ month: 1, day: 1 });
		expect(parseFiscalStart(' ')).toEqual({ month: 1, day: 1 });
		expect(parseFiscalStart('09-15')).toEqual({ month: 9, day: 15 });
		for (const v of ['1-1', '13-01', '00-10', '04-31', '02-29', '2026-01-01', 'x'])
			expect(() => parseFiscalStart(v)).toThrow(/MM-TT/);
	});

	it('Geschäftsjahr nach Ortszeit, auch um Mitternacht und bei Sommerzeit', () => {
		const jan = { month: 1, day: 1 };
		// 31.12. 23:30 Ortszeit gehört noch zum alten Jahr
		expect(iso(fiscalYearStart(new Date('2026-12-31T22:30:00Z'), jan))).toBe(
			'2025-12-31T23:00:00.000Z'
		);
		expect(iso(fiscalYearStart(new Date('2026-12-31T23:00:00Z'), jan))).toBe(
			'2026-12-31T23:00:00.000Z'
		);
		const sep = { month: 9, day: 15 };
		expect(iso(fiscalYearStart(new Date('2026-09-14T21:59:59Z'), sep))).toBe(
			'2025-09-14T22:00:00.000Z'
		);
		expect(iso(fiscalYearStart(new Date('2026-09-14T22:00:00Z'), sep))).toBe(
			'2026-09-14T22:00:00.000Z'
		);
	});

	it('Stichtag: Geschäftsjahr des Eintrags und zwei volle danach bleiben', () => {
		const jan = { month: 1, day: 1 };
		// im Geschäftsjahr 2026: alles vor 2024 verliert den Namen
		expect(iso(cutoff(new Date('2026-06-01T10:00:00Z'), jan))).toBe('2023-12-31T23:00:00.000Z');
		const sep = { month: 9, day: 15 };
		// im Geschäftsjahr ab 15.09.2025: alles vor dem 15.09.2023
		expect(iso(cutoff(new Date('2026-06-01T10:00:00Z'), sep))).toBe('2023-09-14T22:00:00.000Z');
		expect(iso(cutoff(new Date('2026-09-15T10:00:00Z'), sep))).toBe('2024-09-14T22:00:00.000Z');
		// Beginn in der Winterzeit, Stichtag ebenfalls Mitternacht Ortszeit
		const nov = { month: 11, day: 1 };
		expect(iso(cutoff(new Date('2026-12-01T10:00:00Z'), nov))).toBe('2024-10-31T23:00:00.000Z');
		// Beginn am Tag der Zeitumstellung (Sommerzeit)
		const mar = { month: 3, day: 29 };
		expect(iso(cutoff(new Date('2026-04-01T10:00:00Z'), mar))).toBe('2024-03-28T23:00:00.000Z');
	});
});
