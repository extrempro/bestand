/**
 * Benachrichtigungen in der App (Spec Kap. 7): ohne fachliche Inhalte und ohne
 * Namen anderer, nur ein kurzer Hinweis („Neuigkeiten zu Transport 12“) mit
 * Link auf eine eigene Seite. Schreiben nur über die Besitzer-Verbindung;
 * lesen und als gelesen markieren nur die Person selbst (RLS).
 */
import { and, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { db, scoped } from './db/index.ts';
import { personAreaRoles, notifications, persons } from './db/schema.ts';

const LINK = /^\/[a-z0-9/_-]{0,200}$/;
export const LIST_LIMIT = 50;
/** Gelesene nach 90 Tagen, alle nach 365 Tagen löschen (Worker, täglich). */
export const KEEP_READ_DAYS = 90;
export const KEEP_ALL_DAYS = 365;

export interface Notice {
	areaId: string | null;
	/**
	 * Nur anlegen, wenn es noch keinen ungelesenen Hinweis zur Seite gibt; ein vorhandener
	 * wird nicht aufgefrischt und löst keinen neuen Push aus (Hinweise, die jede Person auslösen kann).
	 */
	nurNeu?: boolean;
	kind: string;
	label: string;
	link: string;
}

/** An Personen senden; die auslösende Person selbst bekommt nichts. */
export async function notify(personIds: string[], n: Notice, actorId?: string): Promise<number> {
	let ids = [...new Set(personIds)].filter((id) => id !== actorId);
	if (!ids.length) return 0;
	if (!LINK.test(n.link) || n.label.length < 1 || n.label.length > 80)
		throw new Error('Ungültige Benachrichtigung');
	try {
		// Nur aktive Personen; zu einem Bereich nur, wer dort noch eine Rolle hat
		const ok = await db
			.selectDistinct({ id: persons.id })
			.from(persons)
			.where(
				and(
					inArray(persons.id, ids),
					eq(persons.status, 'active'),
					n.areaId
						? sql`exists (select 1 from ${personAreaRoles} r where r.person_id = ${persons.id} and r.area_id = ${n.areaId} and (r.valid_until is null or r.valid_until > now()))`
						: undefined
				)
			);
		ids = ok.map((r) => r.id);
		if (!ids.length) return 0;
		// Gibt es zur selben Seite schon einen ungelesenen Hinweis, wird er nur
		// aufgefrischt (mit „nurNeu“ gar nicht): kein Fluten, ältere Hinweise werden nicht verdrängt.
		const neu = db.insert(notifications).values(
			ids.map((personId) => ({
				personId,
				areaId: n.areaId,
				kind: n.kind,
				label: n.label,
				link: n.link
			}))
		);
		const target = [notifications.personId, notifications.link];
		const ungelesen = sql`${notifications.readAt} is null`;
		if (n.nurNeu) await neu.onConflictDoNothing({ target, where: ungelesen });
		else
			await neu.onConflictDoUpdate({
				target,
				targetWhere: ungelesen,
				set: { kind: n.kind, label: n.label, createdAt: sql`now()`, pushPending: true }
			});
		return ids.length;
	} catch (err) {
		// Eine fehlende Benachrichtigung darf die eigentliche Aktion nicht scheitern lassen
		console.error('Benachrichtigung fehlgeschlagen:', n.kind, err instanceof Error ? err.name : '');
		return 0;
	}
}

/** Aktive Personen mit einer der Rollen im Bereich. */
export async function peopleWithRole(
	areaId: string,
	roles: ('transport' | 'verwaltung' | 'werkstatt')[]
) {
	const rows = await db
		.selectDistinct({ id: personAreaRoles.personId })
		.from(personAreaRoles)
		.innerJoin(persons, and(eq(persons.id, personAreaRoles.personId), eq(persons.status, 'active')))
		.where(
			and(
				eq(personAreaRoles.areaId, areaId),
				inArray(personAreaRoles.role, roles),
				sql`(${personAreaRoles.validUntil} is null or ${personAreaRoles.validUntil} > now())`
			)
		);
	return rows.map((r) => r.id);
}

export async function unreadCount(personId: string): Promise<number> {
	return scoped(personId, async (tx) => {
		const [r] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(notifications)
			.where(and(eq(notifications.personId, personId), isNull(notifications.readAt)));
		return r?.n ?? 0;
	});
}

export async function listNotifications(personId: string) {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: notifications.id,
				label: notifications.label,
				link: notifications.link,
				createdAt: notifications.createdAt,
				read: sql<boolean>`${notifications.readAt} is not null`
			})
			.from(notifications)
			.where(eq(notifications.personId, personId))
			.orderBy(desc(notifications.createdAt), desc(notifications.id))
			.limit(LIST_LIMIT)
	);
}

/** Als gelesen markieren und den Link zurückgeben (nur eigene). */
export async function openNotification(personId: string, id: number): Promise<string | null> {
	if (!Number.isSafeInteger(id) || id < 1) return null;
	return scoped(personId, async (tx) => {
		const [n] = await tx
			.update(notifications)
			.set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
			.where(and(eq(notifications.id, id), eq(notifications.personId, personId)))
			.returning({ link: notifications.link });
		return n && LINK.test(n.link) ? n.link : null;
	});
}

export async function markAllRead(personId: string): Promise<void> {
	await scoped(personId, (tx) =>
		tx
			.update(notifications)
			.set({ readAt: sql`now()` })
			.where(and(eq(notifications.personId, personId), isNull(notifications.readAt)))
	);
}

/** Aufräumen (Worker): gelesene nach KEEP_READ_DAYS, alle nach KEEP_ALL_DAYS. */
export async function deleteOldNotifications(now = new Date()): Promise<number> {
	const day = 86_400_000;
	const rows = await db
		.delete(notifications)
		.where(
			or(
				and(
					isNotNull(notifications.readAt),
					lt(notifications.readAt, new Date(now.getTime() - KEEP_READ_DAYS * day))
				),
				lt(notifications.createdAt, new Date(now.getTime() - KEEP_ALL_DAYS * day))
			)
		)
		.returning({ id: notifications.id });
	return rows.length;
}
