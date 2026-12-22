/**
 * Begrenzung von Anmeldeversuchen (ASVS V6.3.1) im Arbeitsspeicher. Es läuft
 * genau eine Instanz der Anwendung; nach einem Neustart beginnt die Zählung neu.
 *
 * Ein Versuch wird **vor** der Prüfung gezählt (acquire, synchron): Parallele
 * Anfragen sehen so nie denselben alten Zählerstand. Bei Erfolg wird der
 * Zähler des Kontos zurückgesetzt.
 */
export interface Window {
	limit: number;
	windowMs: number;
}

export class AttemptLimiter {
	private hits = new Map<string, number[]>();
	private readonly opts: Window;
	private aufgeraeumt = 0;
	/** Höchstzahl der Schlüssel im Speicher */
	static readonly MAX_KEYS = 10_000;

	constructor(opts: Window) {
		this.opts = opts;
	}

	/**
	 * Zählt einen Versuch. Gibt 0 zurück, wenn er erlaubt ist, sonst die
	 * restliche Sperrzeit in ms (dann wird nichts gezählt).
	 */
	acquire(key: string, now = Date.now()): number {
		const list = this.prune(key, now);
		if (list.length >= this.opts.limit) {
			// auch ein abgewiesener Versuch zählt als Nutzung: der Zähler bleibt beim Verdrängen
			this.hits.delete(key);
			this.hits.set(key, list);
			return list[0] + this.opts.windowMs - now;
		}
		list.push(now);
		// zuletzt genutzt ans Ende: verdrängt wird, was am längsten ruht (nicht der aktive Zähler)
		this.hits.delete(key);
		this.hits.set(key, list);
		if (this.hits.size > AttemptLimiter.MAX_KEYS) {
			// erst Abgelaufenes entfernen (höchstens einmal je Minute), dann den am längsten ruhenden
			if (now - this.aufgeraeumt > 60_000) {
				this.aufgeraeumt = now;
				for (const [k, v] of this.hits)
					if (v[v.length - 1] <= now - this.opts.windowMs) this.hits.delete(k);
			}
			if (this.hits.size > AttemptLimiter.MAX_KEYS) {
				const first = this.hits.keys().next().value;
				if (first !== undefined) this.hits.delete(first);
			}
		}
		return 0;
	}

	reset(key: string): void {
		this.hits.delete(key);
	}

	private prune(key: string, now: number): number[] {
		return (this.hits.get(key) ?? []).filter((t) => t > now - this.opts.windowMs);
	}
}

const MIN15 = 15 * 60 * 1000;

/** Notfallzugang je Adressbereich (/24 bzw. /48): 20 Versuche in 15 Minuten. */
export const emergencyIpLimiter = new AttemptLimiter({ limit: 20, windowMs: MIN15 });

/**
 * Notfallzugang je Kennung **und** Adressbereich: 5 Versuche in 15 Minuten.
 * Fremde Absender können so das Konto nicht für die IT aussperren.
 */
export const emergencyAccountLimiter = new AttemptLimiter({ limit: 5, windowMs: MIN15 });

/** Protokoll ohne Anmeldung (Fehlversuche, abgebrochene Anmeldungen): 30 Einträge je Adressbereich in 15 Minuten. */
export const anonymousAuditLimiter = new AttemptLimiter({ limit: 30, windowMs: MIN15 });
/** Gebremste Versuche am Notfallzugang: eigenes Kontingent je Adressbereich (seit 0.66.1) */
export const emergencyAuditLimiter = new AttemptLimiter({ limit: 20, windowMs: MIN15 });
/**
 * Fehlversuche am Notfallzugang: Rückhalt im Protokoll (seit 0.66.1). Die Bremse der
 * Anmeldung lässt nur 20 zu; das Kontingent greift erst, falls sie umgangen wird.
 */
export const emergencyFailedAuditLimiter = new AttemptLimiter({ limit: 50, windowMs: MIN15 });

/** Gastzugang (seit 0.62.0): je Adressbereich 20, je Mail und Adressbereich 5 Versuche in 15 Minuten. */
export const guestIpLimiter = new AttemptLimiter({ limit: 20, windowMs: MIN15 });
export const guestAccountLimiter = new AttemptLimiter({ limit: 5, windowMs: MIN15 });

/** Einladungslinks: Aufrufe und Absenden je Adressbereich, 30 in 15 Minuten. */
export const guestSetupLimiter = new AttemptLimiter({ limit: 30, windowMs: MIN15 });
