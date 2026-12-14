import { db } from './db/index.ts';
import { auditLog } from './db/schema.ts';
import { ipPrefix } from './net.ts';
import { anonymousAuditLimiter } from './rate-limit.ts';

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
 */
let suppressedNoted = new Set<string>();
export async function protokollOhneAnmeldung(
	absender: string,
	action: string,
	details: Record<string, unknown>,
	ip: string
): Promise<void> {
	if (anonymousAuditLimiter.acquire(absender) === 0) {
		suppressedNoted.delete(absender);
		await audit({ category: 'security', action, details, ip });
		return;
	}
	if (suppressedNoted.has(absender)) return;
	if (suppressedNoted.size > 10_000) suppressedNoted = new Set();
	suppressedNoted.add(absender);
	await audit({ category: 'security', action: 'audit.suppressed', details: { nach: action }, ip });
}
