/**
 * Wiederkehrende Aufgaben des Workers (Löschfristen, Spec Kap. 11).
 * Ohne Bezug zu SvelteKit, damit der Worker ohne Build läuft.
 */
import { lt, sql } from 'drizzle-orm';
import { deleteExpiredSessions } from '../src/lib/server/auth/session.ts';
import { deleteOldNotifications } from '../src/lib/server/benachrichtigungen.ts';
import { applyRetention } from '../src/lib/server/loeschfrist.ts';
import { deleteStaleSubscriptions } from '../src/lib/server/push.ts';
import { db } from '../src/lib/server/db/index.ts';
import { auditLog } from '../src/lib/server/db/schema.ts';
import { removeOrphans } from './bilder.ts';

/** Protokolleinträge werden nach dieser Zeit gelöscht (docs/datenschutz.md). */
export const AUDIT_RETENTION_DAYS = 365;

export async function aufraeumen(): Promise<{
	sessions: number;
	audit: number;
	files: number;
	notifications: number;
	push: number;
	history: number;
}> {
	const sessionCount = await deleteExpiredSessions();
	const removed = await db
		.delete(auditLog)
		.where(lt(auditLog.at, sql`now() - ${`${AUDIT_RETENTION_DAYS} days`}::interval`))
		.returning({ id: auditLog.id });
	const fileCount = await removeOrphans();
	const notificationCount = await deleteOldNotifications();
	const pushCount = await deleteStaleSubscriptions();
	// Personenbezug im Verlauf nach zwei vollen Geschäftsjahren entfernen
	const r = await applyRetention();
	const history =
		r.carrierMovements + r.itemEvents + r.stockEvents + r.transports + r.transportEvents;
	return {
		sessions: sessionCount,
		audit: removed.length,
		files: fileCount,
		notifications: notificationCount,
		push: pushCount,
		history
	};
}
