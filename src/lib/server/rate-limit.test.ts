import { describe, expect, it } from 'vitest';
import { FailureLimiter } from './rate-limit.ts';

describe('Fehlversuche je Absender', () => {
	it('sperrt nach dem Limit bis zum Ende des Zeitfensters', () => {
		const l = new FailureLimiter({ limit: 3, windowMs: 1000 });
		for (let i = 0; i < 3; i++) {
			expect(l.blockedForMs('a', 100)).toBe(0);
			l.fail('a', 100 + i);
		}
		expect(l.blockedForMs('a', 200)).toBe(900);
		expect(l.blockedForMs('b', 200)).toBe(0);
		expect(l.blockedForMs('a', 1101)).toBe(0);
	});
});
