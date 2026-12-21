/**
 * Eigene Sitzungen in PostgreSQL (Spec Kap. 4, ASVS V7).
 * Im Cookie steht ein zufälliges Token, in der Datenbank nur sein SHA-256.
 *
 * Grenzen: Microsoft-Anmeldung 8 Stunden ohne Aktivität, höchstens 12 Stunden
 * (Sperren und Gruppen aus Entra wirken spätestens am nächsten Arbeitstag);
 * Notfallzugang 30 Minuten ohne Aktivität, höchstens 12 Stunden; Gäste 2 Stunden ohne
 * Aktivität, höchstens 12 Stunden und nie über das Ende ihres Zugangs hinaus (seit 0.62.0).
 */
import { darstellung, type Darstellung } from '../../darstellung.ts';
import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { and, eq, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { persons, sessions } from '../db/schema.ts';
import { ipPrefix } from '../net.ts';

export const SESSION_COOKIE = '__Host-bestand-sitzung';

const HOUR = 60 * 60 * 1000;
export const LIMITS = {
	entra: { idleMs: 8 * HOUR, maxMs: 12 * HOUR },
	local: { idleMs: 30 * 60 * 1000, maxMs: 12 * HOUR },
	gast: { idleMs: 2 * HOUR, maxMs: 12 * HOUR }
} as const;
/** lastActiveAt nur schreiben, wenn älter als das – spart Schreibzugriffe. */
const TOUCH_INTERVAL_MS = 60 * 1000;

export type AuthMethod = keyof typeof LIMITS;

export function hashToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

export interface SessionPerson {
	id: string;
	email: string;
	displayName: string;
	systemAdmin: boolean;
	appearance: Darstellung;
	/** Führung schon gesehen (beendet oder abgebrochen) */
	guided: boolean;
}

export interface ValidSession {
	id: string;
	authMethod: AuthMethod;
	person: SessionPerson;
}

export async function createSession(
	personId: string,
	authMethod: AuthMethod,
	meta: { userAgent?: string | null; ip?: string | null }
): Promise<{ token: string; expiresAt: Date }> {
	const token = randomBytes(32).toString('base64url');
	const expiresAt = new Date(Date.now() + LIMITS[authMethod].maxMs);
	await db.insert(sessions).values({
		id: hashToken(token),
		personId,
		authMethod,
		expiresAt,
		userAgent: meta.userAgent?.slice(0, 300) ?? null,
		ipPrefix: ipPrefix(meta.ip)
	});
	await db.update(persons).set({ lastLoginAt: new Date() }).where(eq(persons.id, personId));
	return { token, expiresAt };
}

/** Prüft das Token; abgelaufene, inaktive oder gesperrte Sitzungen werden sofort gelöscht. */
export async function validateSession(token: string): Promise<ValidSession | null> {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const id = hashToken(token);
	const [row] = await db
		.select({
			id: sessions.id,
			authMethod: sessions.authMethod,
			lastActiveAt: sessions.lastActiveAt,
			expiresAt: sessions.expiresAt,
			person: {
				id: persons.id,
				email: persons.email,
				displayName: persons.displayName,
				systemAdmin: persons.systemAdmin,
				appearance: persons.appearance,
				guidedAt: persons.guidedAt,
				status: persons.status,
				authSource: persons.authSource,
				accessUntil: persons.accessUntil
			}
		})
		.from(sessions)
		.innerJoin(persons, eq(persons.id, sessions.personId))
		.where(eq(sessions.id, id));
	if (!row) return null;

	const now = Date.now();
	const idle = now - row.lastActiveAt.getTime() > LIMITS[row.authMethod].idleMs;
	// Gäste: Zugang beendet oder Sitzung passt nicht zum Konto
	const gastVorbei =
		(row.person.authSource === 'gast') !== (row.authMethod === 'gast') ||
		(row.person.accessUntil !== null && row.person.accessUntil.getTime() <= now);
	if (idle || gastVorbei || row.expiresAt.getTime() <= now || row.person.status !== 'active') {
		await db.delete(sessions).where(eq(sessions.id, id));
		return null;
	}
	if (now - row.lastActiveAt.getTime() > TOUCH_INTERVAL_MS) {
		await db
			.update(sessions)
			.set({ lastActiveAt: new Date(now) })
			.where(eq(sessions.id, id));
	}
	const { id: personId, email, displayName, systemAdmin } = row.person;
	return {
		id: row.id,
		authMethod: row.authMethod,
		person: {
			id: personId,
			email,
			displayName,
			systemAdmin,
			appearance: darstellung(row.person.appearance),
			guided: row.person.guidedAt !== null
		}
	};
}

export async function invalidateSession(token: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

/** Alle Sitzungen einer Person beenden (z. B. Notfallzugang neu eingerichtet). */
export async function endAllSessions(personId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.personId, personId));
}

const cookieOptions = { path: '/', httpOnly: true, secure: true, sameSite: 'lax' } as const;

export function setSessionCookie(cookies: Cookies, token: string, expiresAt: Date) {
	cookies.set(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

export function deleteSessionCookie(cookies: Cookies) {
	cookies.delete(SESSION_COOKIE, cookieOptions);
}

/** Abgelaufene und inaktive Sitzungen löschen (Worker, täglich). */
export async function deleteExpiredSessions(): Promise<number> {
	const rows = await db
		.delete(sessions)
		.where(
			or(
				lt(sessions.expiresAt, new Date()),
				and(
					eq(sessions.authMethod, 'entra'),
					lt(sessions.lastActiveAt, sql`now() - ${`${LIMITS.entra.idleMs} milliseconds`}::interval`)
				),
				and(
					eq(sessions.authMethod, 'local'),
					lt(sessions.lastActiveAt, sql`now() - ${`${LIMITS.local.idleMs} milliseconds`}::interval`)
				),
				and(
					eq(sessions.authMethod, 'gast'),
					lt(sessions.lastActiveAt, sql`now() - ${`${LIMITS.gast.idleMs} milliseconds`}::interval`)
				)
			)
		)
		.returning({ id: sessions.id });
	return rows.length;
}
