/**
 * Zusammenstellungen (Spec Kap. 6.1, seit 0.71.0): Teile, die zusammengehören, mit Nummer
 * („1/8“). Ein Teil gehört höchstens zu einer. Alles über scoped() (RLS): Gäste sehen sie
 * nicht. Ausgesonderte Teile zählen nicht mit.
 */
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { ein } from '../begriffe.ts';
import { cleanLabel, searchKey, validLookup } from '../lager.ts';
import type { GroupHint } from '../zusammenstellungen.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { scoped, type ScopedTx } from './db/index.ts';
import { carriers, itemGroupMembers, itemGroups, items, locations } from './db/schema.ts';
import { isUuid, type Who } from './lager.ts';
import { AttemptLimiter } from './rate-limit.ts';

/** Höchstens so viele Teile je Zusammenstellung (so viele Zeilen hat auch ein Transport) */
export const MAX_MEMBERS = 50;
/** Höchstens so viele Zusammenstellungen je Bereich */
export const MAX_GROUPS = 1000;
export const MAX_NAME = 80;
/** Änderungen je Person: höchstens 200 in 10 Minuten */
export const groupLimiter = new AttemptLimiter({ limit: 200, windowMs: 10 * 60_000 });

/** Höchstens so viele Zusammenstellungen in einem Hinweis (ein Träger mit sehr vielen) */
const MAX_HINTS = 200;

type Saved<T = object> = ({ ok: true } & T) | { ok: false; message: string };
const TOO_MANY = { ok: false as const, message: 'Zu viele Änderungen. Bitte später noch einmal.' };
const CHANGED = { ok: false as const, message: 'Das hat sich gerade geändert. Bitte neu laden.' };
const errorCode = (e: unknown) =>
	(e as { cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code;

/**
 * Eine Sperre je Bereich für alles, was Mitglieder oder Zahl ändert: keine doppelten
 * Positionen, Höchstzahlen halten, kein Deadlock zwischen zwei Zusammenstellungen.
 */
const lockArea = (tx: ScopedTx, areaId: string) =>
	tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('group:' || ${areaId}, 17))`);

function cleanName(raw: string): string | null {
	const v = cleanLabel(raw, 200);
	return v.length >= 1 && Array.from(v).length <= MAX_NAME ? v : null;
}

/** „1/8“ eines Teils als SQL (Abfrage auf item, Namen fest: drizzle lässt sie sonst weg), null ohne Zusammenstellung oder wenn ausgesondert. */
export const groupNumber = sql<string | null>`(
	select (select count(*) from item_group_member m2 join item i2 on i2.id = m2.item_id and i2.status <> 'retired'
			where m2.group_id = m.group_id and (m2.position, m2.item_id) <= (m.position, m.item_id))
		|| '/' ||
		(select count(*) from item_group_member m3 join item i3 on i3.id = m3.item_id and i3.status <> 'retired'
			where m3.group_id = m.group_id)
	from item_group_member m where m.item_id = item.id and item.status <> 'retired')`;

export function listGroups(personId: string, areaId: string) {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: itemGroups.id,
				name: itemGroups.name,
				members: sql<number>`(select count(*)::int from item_group_member m join item i on i.id = m.item_id and i.status <> 'retired' where m.group_id = item_group.id)`
			})
			.from(itemGroups)
			.where(eq(itemGroups.areaId, areaId))
			.orderBy(asc(sql`lower(${itemGroups.name})`))
			.limit(MAX_GROUPS)
	);
}

export async function getGroup(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	return scoped(personId, async (tx) => {
		const [g] = await tx
			.select({ id: itemGroups.id, name: itemGroups.name })
			.from(itemGroups)
			.where(and(eq(itemGroups.id, id), eq(itemGroups.areaId, areaId)));
		if (!g) return null;
		const members = await tx
			.select({
				id: items.id,
				code: items.code,
				title: items.title,
				status: items.status,
				number: groupNumber,
				carrier: carriers.code,
				slot: locations.label
			})
			.from(itemGroupMembers)
			.innerJoin(items, eq(items.id, itemGroupMembers.itemId))
			.leftJoin(carriers, eq(carriers.id, items.carrierId))
			.leftJoin(locations, eq(locations.id, items.slotId))
			.where(eq(itemGroupMembers.groupId, id))
			.orderBy(asc(itemGroupMembers.position), asc(itemGroupMembers.itemId));
		return {
			...g,
			members: members.map(({ carrier, slot, ...m }) => ({
				...m,
				place: carrier ? `auf ${carrier}` : slot ? `Fach ${slot}` : 'ohne Ort'
			}))
		};
	});
}

/** Zusammenstellung eines Teils (innerhalb einer Abfrage von getItem). */
export async function groupOfItem(tx: ScopedTx, itemId: string) {
	const [g] = await tx
		.select({ id: itemGroups.id, name: itemGroups.name, number: groupNumber })
		.from(itemGroupMembers)
		.innerJoin(itemGroups, eq(itemGroups.id, itemGroupMembers.groupId))
		.innerJoin(items, eq(items.id, itemGroupMembers.itemId))
		.where(eq(itemGroupMembers.itemId, itemId));
	return g ?? null;
}

export async function createGroup(
	who: Who,
	areaId: string,
	raw: string
): Promise<Saved<{ id: string }>> {
	const name = cleanName(raw);
	if (!name) return { ok: false, message: `Bitte einen Namen mit 1 bis ${MAX_NAME} Zeichen.` };
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	try {
		const row = await scoped(who.personId, async (tx) => {
			await lockArea(tx, areaId);
			if ((await tx.$count(itemGroups, eq(itemGroups.areaId, areaId))) >= MAX_GROUPS) return null;
			const [r] = await tx
				.insert(itemGroups)
				.values({ areaId, name })
				.returning({ id: itemGroups.id });
			return r;
		});
		if (!row) return { ok: false, message: `Höchstens ${MAX_GROUPS} je Bereich.` };
		await log(who, areaId, 'group.created', row.id, { name });
		return { ok: true, id: row.id };
	} catch (e) {
		return nameError(e);
	}
}

function nameError(e: unknown): { ok: false; message: string } {
	if (errorCode(e) === '23505')
		return { ok: false, message: 'Diesen Namen gibt es im Bereich schon.' };
	if (errorCode(e) === '42501') return { ok: false, message: 'Kein Recht.' };
	throw e;
}

export async function renameGroup(
	who: Who,
	areaId: string,
	id: string,
	raw: string
): Promise<Saved> {
	const name = cleanName(raw);
	if (!name) return { ok: false, message: `Bitte einen Namen mit 1 bis ${MAX_NAME} Zeichen.` };
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	try {
		const r = await scoped(who.personId, (tx) =>
			tx
				.update(itemGroups)
				.set({ name })
				.where(and(eq(itemGroups.id, id), eq(itemGroups.areaId, areaId)))
				.returning({ id: itemGroups.id })
		);
		if (!r.length) return CHANGED;
		await log(who, areaId, 'group.renamed', id, { name });
		return { ok: true };
	} catch (e) {
		return nameError(e);
	}
}

/** Auflösen: die Teile bleiben, nur die Zusammengehörigkeit geht verloren. */
export async function dissolveGroup(who: Who, areaId: string, id: string): Promise<Saved> {
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	const r = await scoped(who.personId, async (tx) => {
		await lockArea(tx, areaId);
		const codes = await tx
			.select({ code: items.code })
			.from(itemGroupMembers)
			.innerJoin(items, eq(items.id, itemGroupMembers.itemId))
			.where(and(eq(itemGroupMembers.groupId, id), eq(itemGroupMembers.areaId, areaId)))
			.orderBy(asc(itemGroupMembers.position));
		const [gone] = await tx
			.delete(itemGroups)
			.where(and(eq(itemGroups.id, id), eq(itemGroups.areaId, areaId)))
			.returning({ name: itemGroups.name });
		return gone && { name: gone.name, codes: codes.map((c) => c.code) };
	});
	if (!r) return CHANGED;
	await log(who, areaId, 'group.dissolved', id, r);
	return { ok: true };
}

/**
 * Teile über ihre Kennung ans Ende hinzufügen. Alles oder nichts: bei einer unbekannten
 * Kennung oder einem Teil aus einer anderen Zusammenstellung ändert sich nichts.
 */
export async function addMembers(
	who: Who,
	areaId: string,
	id: string,
	codes: string[]
): Promise<Saved<{ added: number }>> {
	const B = await begriffeFuerBereich(areaId);
	if (!codes.length)
		return { ok: false, message: `Bitte die Kennung von ${ein(B.teil, 'dat')} angeben.` };
	const many = {
		ok: false as const,
		message: `Höchstens ${MAX_MEMBERS} ${B.teil.mehr} je ${B.gruppe.ein}.`
	};
	if (codes.length > MAX_MEMBERS) return many;
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	const keys = [...new Set(codes.map((c) => (validLookup(c) ? searchKey(c) : '')))];
	try {
		const r = await scoped(
			who.personId,
			async (tx): Promise<Saved<{ added: number; codes: string[] }>> => {
				await lockArea(tx, areaId);
				const found = await tx
					.select({
						id: items.id,
						code: items.code,
						key: items.searchKey,
						status: items.status,
						groupId: itemGroupMembers.groupId,
						group: itemGroups.name
					})
					.from(items)
					.leftJoin(itemGroupMembers, eq(itemGroupMembers.itemId, items.id))
					.leftJoin(itemGroups, eq(itemGroups.id, itemGroupMembers.groupId))
					.where(and(eq(items.areaId, areaId), inArray(items.searchKey, keys)));
				const byKey = new Map(found.map((f) => [f.key, f]));
				const unknown = codes.filter((c) => !validLookup(c) || !byKey.has(searchKey(c)));
				if (unknown.length)
					return {
						ok: false,
						message: `Nicht gefunden: ${unknown
							.slice(0, 5)
							.map((c) => c.slice(0, 20))
							.join(', ')}${unknown.length > 5 ? ' …' : ''}`
					};
				const other = found.find((f) => f.groupId && f.groupId !== id);
				if (other)
					return {
						ok: false,
						message: `${other.code} gehört schon zu „${other.group}“. Bitte dort zuerst entfernen.`
					};
				const retired = found.find((f) => f.status === 'retired');
				if (retired) return { ok: false, message: `${retired.code} ist ausgesondert.` };
				const fresh = keys.map((k) => byKey.get(k)!).filter((f) => !f.groupId);
				const [{ n, last }] = await tx
					.select({
						n: sql<number>`count(*)::int`,
						last: sql<number>`coalesce(max(${itemGroupMembers.position}), 0)::int`
					})
					.from(itemGroupMembers)
					.where(eq(itemGroupMembers.groupId, id));
				if (n + fresh.length > MAX_MEMBERS) return many;
				if (fresh.length)
					await tx.insert(itemGroupMembers).values(
						fresh.map((f, i) => ({
							itemId: f.id,
							groupId: id,
							areaId,
							position: last + i + 1
						}))
					);
				return { ok: true, added: fresh.length, codes: fresh.map((f) => f.code) };
			}
		);
		if (!r.ok) return r;
		if (r.added) await log(who, areaId, 'group.members', id, { added: r.codes });
		return { ok: true, added: r.added };
	} catch (e) {
		// inzwischen woanders zugeordnet bzw. aufgelöst
		if (errorCode(e) === '23505' || errorCode(e) === '23503') return CHANGED;
		if (errorCode(e) === '42501') return { ok: false, message: 'Kein Recht.' };
		throw e;
	}
}

export async function removeMember(
	who: Who,
	areaId: string,
	id: string,
	itemId: string
): Promise<Saved> {
	if (!isUuid(itemId)) return CHANGED;
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	const code = await scoped(who.personId, async (tx) => {
		await lockArea(tx, areaId);
		const [gone] = await tx
			.delete(itemGroupMembers)
			.where(
				and(
					eq(itemGroupMembers.itemId, itemId),
					eq(itemGroupMembers.groupId, id),
					eq(itemGroupMembers.areaId, areaId)
				)
			)
			.returning({ id: itemGroupMembers.itemId });
		if (!gone) return null;
		const [item] = await tx.select({ code: items.code }).from(items).where(eq(items.id, itemId));
		return item.code;
	});
	if (!code) return CHANGED;
	await log(who, areaId, 'group.members', id, { removed: code });
	return { ok: true };
}

/** Ein Teil einen Platz nach vorn oder hinten; am Rand ändert sich nichts. */
export async function moveMember(
	who: Who,
	areaId: string,
	id: string,
	itemId: string,
	direction: string
): Promise<Saved<{ changed: boolean }>> {
	if (!isUuid(itemId) || (direction !== 'hoch' && direction !== 'runter')) return CHANGED;
	if (groupLimiter.acquire(who.personId) > 0) return TOO_MANY;
	const moved = await scoped(who.personId, async (tx) => {
		await lockArea(tx, areaId);
		const order = await tx
			.select({
				itemId: itemGroupMembers.itemId,
				position: itemGroupMembers.position,
				code: items.code
			})
			.from(itemGroupMembers)
			.innerJoin(items, eq(items.id, itemGroupMembers.itemId))
			.where(and(eq(itemGroupMembers.groupId, id), eq(itemGroupMembers.areaId, areaId)))
			.orderBy(asc(itemGroupMembers.position), asc(itemGroupMembers.itemId));
		const from = order.findIndex((m) => m.itemId === itemId.toLowerCase());
		if (from < 0) return null;
		const { code } = order[from];
		const to = from + (direction === 'hoch' ? -1 : 1);
		if (to < 0 || to >= order.length) return { code, changed: false };
		[order[from], order[to]] = [order[to], order[from]];
		let changed = false;
		for (const [i, member] of order.entries()) {
			if (member.position === i + 1) continue;
			const rows = await tx
				.update(itemGroupMembers)
				.set({ position: i + 1 })
				.where(and(eq(itemGroupMembers.itemId, member.itemId), eq(itemGroupMembers.groupId, id)))
				.returning({ id: itemGroupMembers.itemId });
			if (rows.length) changed = true;
		}
		// Zeilen da, aber nichts geändert: kein Schreibrecht (RLS)
		return changed ? { code, changed } : null;
	});
	if (!moved) return CHANGED;
	if (moved.changed) await log(who, areaId, 'group.members', id, { moved: moved.code, direction });
	return { ok: true, changed: moved.changed };
}

/** Zusammenstellungen eines Teils bzw. der Ladung eines Trägers (Hinweis beim Transport). */
export async function groupsFor(
	tx: ScopedTx,
	areaId: string,
	target: { itemId: string } | { carrierId: string }
): Promise<GroupHint[]> {
	// ein ausgesondertes Teil lässt sich nicht transportieren und zählt nicht mit
	const own =
		'itemId' in target
			? sql`i.id = ${target.itemId}`
			: sql`i.area_id = ${areaId} and i.carrier_id = ${target.carrierId}`;
	const groups = await tx
		.select({ id: itemGroups.id })
		.from(itemGroups)
		.where(
			and(
				eq(itemGroups.areaId, areaId),
				sql`item_group.id in (select m.group_id from item_group_member m join item i on i.id = m.item_id where ${own} and i.status <> 'retired')`
			)
		)
		.orderBy(asc(itemGroups.name))
		.limit(MAX_HINTS);
	if (!groups.length) return [];
	const rows = await tx
		.select({
			id: itemGroups.id,
			name: itemGroups.name,
			code: items.code,
			carrier: carriers.code
		})
		.from(itemGroups)
		.innerJoin(itemGroupMembers, eq(itemGroupMembers.groupId, itemGroups.id))
		.innerJoin(items, eq(items.id, itemGroupMembers.itemId))
		.leftJoin(carriers, eq(carriers.id, items.carrierId))
		.where(
			and(
				inArray(
					itemGroups.id,
					groups.map((g) => g.id)
				),
				ne(items.status, 'retired')
			)
		)
		.orderBy(asc(itemGroups.name), asc(itemGroupMembers.position), asc(itemGroupMembers.itemId));
	const out = new Map<string, GroupHint>();
	for (const r of rows) {
		const g = out.get(r.id) ?? { id: r.id, name: r.name, members: [] };
		g.members.push({ code: r.code, carrier: r.carrier });
		out.set(r.id, g);
	}
	return [...out.values()];
}

function log(
	who: Who,
	areaId: string,
	action: string,
	entityId: string,
	details: Record<string, unknown>
) {
	return audit({
		category: 'admin',
		action,
		actorId: who.personId,
		areaId,
		entityType: 'group',
		entityId,
		details,
		ip: who.ip
	});
}
