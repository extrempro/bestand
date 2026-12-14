import { describe, expect, it } from 'vitest';
import { remainingWaitMs, requiredWaitMs } from './throttle.ts';

describe('Wartezeit nach Fehlversuchen', () => {
	it('die ersten Versuche ohne Wartezeit, danach wachsend bis 15 Minuten', () => {
		expect(requiredWaitMs(4)).toBe(0);
		expect(requiredWaitMs(5)).toBe(2000);
		expect(requiredWaitMs(6)).toBe(4000);
		expect(requiredWaitMs(40)).toBe(15 * 60 * 1000);
	});
	it('Restzeit ab dem letzten Fehlversuch', () => {
		const at = new Date(1_000_000);
		expect(remainingWaitMs(5, at, 1_000_500)).toBe(1500);
		expect(remainingWaitMs(5, at, 1_003_000)).toBe(0);
		expect(remainingWaitMs(9, null)).toBe(0);
	});
});
