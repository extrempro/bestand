import { db } from './db/index.ts';
import { auditLog } from './db/schema.ts';
import { ipPrefix } from './net.ts';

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
