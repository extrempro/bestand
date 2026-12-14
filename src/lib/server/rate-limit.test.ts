import { describe, expect, it } from 'vitest';
import { AttemptLimiter } from './rate-limit.ts';

describe('Begrenzung von Anmeldeversuchen', () => {
	it('zählt vor der Prüfung und sperrt nach dem Limit bis zum Ende des Fensters', () => {
		const l = new AttemptLimiter({ limit: 3, windowMs: 1000 });
		expect(l.acquire('a', 100)).toBe(0);
		expect(l.acquire('a', 101)).toBe(0);
		expect(l.acquire('a', 102)).toBe(0);
		expect(l.acquire('a', 200)).toBe(900);
		expect(l.acquire('b', 200)).toBe(0);
		expect(l.acquire('a', 1101)).toBe(0);
	});
	it('viele gleichzeitige Versuche: nur so viele wie das Limit erlaubt', () => {
		const l = new AttemptLimiter({ limit: 5, windowMs: 60_000 });
		const erlaubt = Array.from({ length: 40 }, () => l.acquire('k', 1000)).filter((w) => w === 0);
		expect(erlaubt).toHaveLength(5);
	});
	it('Zurücksetzen nach Erfolg', () => {
		const l = new AttemptLimiter({ limit: 1, windowMs: 1000 });
		l.acquire('a', 0);
		expect(l.acquire('a', 1)).toBeGreaterThan(0);
		l.reset('a');
		expect(l.acquire('a', 2)).toBe(0);
	});
});
