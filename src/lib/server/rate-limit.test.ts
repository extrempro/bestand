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

	it('Speichergrenze verdrängt den am längsten ruhenden, nicht den aktiven Schlüssel (0.66.1)', () => {
		const l = new AttemptLimiter({ limit: 2, windowMs: 60_000 });
		const t = 1_000_000;
		expect(l.acquire('aktiv', t)).toBe(0);
		expect(l.acquire('aktiv', t + 1)).toBe(0);
		for (let i = 0; i < AttemptLimiter.MAX_KEYS - 1; i++) l.acquire(`x${i}`, t + 2);
		// aktiv erneut versucht: gesperrt, rückt ans Ende
		expect(l.acquire('aktiv', t + 3)).toBeGreaterThan(0);
		l.reset('x0');
		l.acquire('x0', t + 3);
		// neue Schlüssel verdrängen zuerst ältere, nicht den gerade abgewiesenen aktiven
		for (let i = 0; i < 5; i++) l.acquire(`neu${i}`, t + 4);
		expect(l.acquire('aktiv', t + 5)).toBeGreaterThan(0);
	});

	it('Abgelaufene Schlüssel werden vor dem Verdrängen entfernt', () => {
		const l = new AttemptLimiter({ limit: 1, windowMs: 1_000 });
		for (let i = 0; i < AttemptLimiter.MAX_KEYS; i++) l.acquire(`alt${i}`, 0);
		expect(l.acquire('aktiv', 100_000)).toBe(0);
		// alles Alte war abgelaufen und ist weg; der neue Zähler gilt weiter
		for (let i = 0; i < 100; i++) l.acquire(`neu${i}`, 100_001);
		expect(l.acquire('aktiv', 100_002)).toBeGreaterThan(0);
	});
});
