import { db } from './db/index.ts';
import { auditLog } from './db/schema.ts';
import { ipPrefix } from './net.ts';
import { anonymousAuditLimiter, emergencyAuditLimiter } from './rate-limit.ts';

export interface AuditEntry {
	category: 'admin' | 'security';
	action: string;
	actorId?: string | null;
	areaId?: string | null;
	entityType?: string;
	entityId?: string;
	/** Nie Passwörter, Tokens, Codes oder fachliche Inhalte */
	details?: Record<string, unknown>;
	ip?: string | null;
}

/** Schreibt einen Protokolleintrag. Fehler beim Protokollieren brechen die Anfrage nicht ab. */
export async function audit(entry: AuditEntry): Promise<void> {
	try {
		await db.insert(auditLog).values({
			category: entry.category,
			action: entry.action,
			actorId: entry.actorId ?? null,
			areaId: entry.areaId ?? null,
			entityType: entry.entityType,
			entityId: entry.entityId,
			details: entry.details,
			ipPrefix: ipPrefix(entry.ip)
		});
	} catch (err) {
		console.error('Protokolleintrag fehlgeschlagen:', entry.action, err);
	}
}

/**
 * Protokoll für Ereignisse ohne Anmeldung (Fehlversuche, abgebrochene
 * Anmeldungen). Je Adressbereich begrenzt, damit niemand das Protokoll
 * flutet; der erste unterdrückte Eintrag wird als „audit.suppressed“ vermerkt.
 *
 * Notfallzugang (seit 0.66.1) mit eigenem Kontingent: Fehlversuche werden immer
 * protokolliert (die Bremse lässt höchstens 20 je 15 Minuten zu), gebremste Versuche
 * je Adressbereich bis 20 je 15 Minuten. Andere Ereignisse können sie nicht verdrängen.
 */
let suppressedNoted = new Set<string>();

/** Welches Kontingent gilt; null: immer protokollieren */
function kontingent(action: string, absender: string) {
	if (action === 'login.local.failed') return null;
	if (action.startsWith('login.local.'))
		return { limiter: emergencyAuditLimiter, schluessel: `notfall|${absender}` };
	return { limiter: anonymousAuditLimiter, schluessel: absender };
}
export async function protokollOhneAnmeldung(
	absender: string,
	action: string,
	details: Record<string, unknown>,
	ip: string
): Promise<void> {
	const k = kontingent(action, absender);
	if (!k || k.limiter.acquire(k.schluessel) === 0) {
		if (k) suppressedNoted.delete(k.schluessel);
		await audit({ category: 'security', action, details, ip });
		return;
	}
	if (suppressedNoted.has(k.schluessel)) return;
	if (suppressedNoted.size > 10_000) suppressedNoted = new Set();
	suppressedNoted.add(k.schluessel);
	await audit({ category: 'security', action: 'audit.suppressed', details: { nach: action }, ip });
}
