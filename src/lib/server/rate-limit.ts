/**
 * Begrenzung von Fehlversuchen je Absender (ASVS V6.3.1), zusätzlich zur
 * Wartezeit je Konto (auth/throttle.ts). Im Arbeitsspeicher: Es läuft genau
 * eine Instanz der Anwendung; nach einem Neustart beginnt die Zählung neu.
 */
export interface Window {
	limit: number;
	windowMs: number;
}

export class FailureLimiter {
	private hits = new Map<string, number[]>();
	private readonly opts: Window;

	constructor(opts: Window) {
		this.opts = opts;
	}

	/** Restliche Sperrzeit in ms für diesen Schlüssel; 0 = darf versuchen. */
	blockedForMs(key: string, now = Date.now()): number {
		const list = this.prune(key, now);
		if (list.length < this.opts.limit) return 0;
		return list[0] + this.opts.windowMs - now;
	}

	fail(key: string, now = Date.now()): void {
		const list = this.prune(key, now);
		list.push(now);
		this.hits.set(key, list);
		// Speicher begrenzen: älteste Schlüssel verwerfen
		if (this.hits.size > 10_000) {
			const first = this.hits.keys().next().value;
			if (first !== undefined) this.hits.delete(first);
		}
	}

	private prune(key: string, now: number): number[] {
		const list = (this.hits.get(key) ?? []).filter((t) => t > now - this.opts.windowMs);
		if (list.length) this.hits.set(key, list);
		else this.hits.delete(key);
		return list;
	}
}

/** Notfallzugang: höchstens 20 Fehlversuche je Adressbereich in 15 Minuten. */
export const emergencyLoginLimiter = new FailureLimiter({ limit: 20, windowMs: 15 * 60 * 1000 });
