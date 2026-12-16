/**
 * Scannen (Spec Kap. 6.3): Scan erkennen und Teile bewegen. Einlagern und
 * Auslagern nutzen die Funktionen des Lagers; Teile ändern nur Bearbeiten und
 * Bereichsverwaltung (RLS). Alles über scoped().
 */
import { and, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { searchKey, validLookup } from '#lib/lager.ts';
import { ITEM_STATUSES, type ItemStatus } from '#lib/teile.ts';
import { audit } from '../audit.ts';
import { begriffeFuerBereich } from '../begriffe.ts';
import { scoped } from '../db/index.ts';
import {
	carriers,
	carrierTypes,
	itemEvents,
	items,
	itemTypes,
	locations,
	stockItems
} from '../db/schema.ts';
import { isUuid, type Who } from '../lager.ts';

export type ScanKind = 'carrier' | 'slot' | 'item' | 'stock';
export interface ScanHit {
	kind: ScanKind;
	id: string;
	label: string;
	info: string;
	/** Träger: steht in Fach … ; Teil: liegt auf/in … */
	where: string | null;
}

/** Höchstlänge eines Scans (Etiketten der App sind viel kürzer). */
export const MAX_SCAN = 40;

/**
 * Scan erkennen: Kennungen sind im Bereich eindeutig (Datenbank), daher
 * genau ein Treffer oder keiner. Unabhängig von Schreibweise und Leerzeichen.
 */
export async function identify(
	personId: string,
	areaId: string,
	raw: string,
	/** ohne Profil „Träger“ keine Träger erkennen (Spec Kap. 6.10) */
	withCarriers = true
): Promise<ScanHit | null> {
	const v = raw.trim();
	if (!v || v.length > MAX_SCAN || !validLookup(v)) return null;
	const key = searchKey(v);
	if (!key) return null;
	return scoped(personId, async (tx) => {
		const [c] = await tx
			.select({
				id: carriers.id,
				label: carriers.code,
				info: carrierTypes.name,
				where: sql<string | null>`(select l.label from location l where l.id = ${carriers.slotId})`
			})
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(
				and(eq(carriers.areaId, areaId), eq(carriers.searchKey, key), eq(carriers.active, true))
			);
		if (c && withCarriers)
			return { kind: 'carrier' as const, ...c, where: c.where ? `Fach ${c.where}` : 'außerhalb' };
		const parent = alias(locations, 'parent');
		const [s] = await tx
			.select({
				id: locations.id,
				label: locations.label,
				info: sql<string>`coalesce(${parent.label}, '')`
			})
			.from(locations)
			.leftJoin(parent, eq(parent.id, locations.parentId))
			.where(
				and(eq(locations.areaId, areaId), eq(locations.kind, 'slot'), eq(locations.searchKey, key))
			);
		if (s) return { kind: 'slot' as const, ...s, where: null };
		const [i] = await tx
			.select({
				id: items.id,
				label: items.code,
				info: sql<string>`${items.title} || ' · ' || ${itemTypes.name}`,
				where: sql<string | null>`coalesce(
					(select 'auf ' || c.code from carrier c where c.id = ${items.carrierId}),
					(select 'Fach ' || l.label from location l where l.id = ${items.slotId}))`
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.where(and(eq(items.areaId, areaId), eq(items.searchKey, key)));
		if (i) return { kind: 'item' as const, ...i };
		const [m] = await tx
			.select({ id: stockItems.id, label: stockItems.code, info: stockItems.title })
			.from(stockItems)
			.where(
				and(
					eq(stockItems.areaId, areaId),
					eq(stockItems.searchKey, key),
					eq(stockItems.active, true)
				)
			);
		if (m) return { kind: 'stock' as const, ...m, where: null };
		return null;
	});
}

export type ItemResult =
	{ ok: true; label: string; note?: string } | { ok: false; message: string };

/** Teil auf einen Träger laden (Beladen, Alles in einem). */
export async function loadItem(
	who: Who,
	areaId: string,
	itemId: string,
	carrierId: string
): Promise<ItemResult> {
	if (!isUuid(itemId) || !isUuid(carrierId)) return { ok: false, message: 'Nicht gefunden.' };
	const res = await scoped(who.personId, async (tx): Promise<ItemResult> => {
		const [c] = await tx
			.select({ id: carriers.id, code: carriers.code })
			.from(carriers)
			.where(
				and(eq(carriers.id, carrierId), eq(carriers.areaId, areaId), eq(carriers.active, true))
			);
		if (!c)
			return {
				ok: false,
				message: `${(await begriffeFuerBereich(areaId)).traeger.ein} nicht gefunden.`
			};
		const [it] = await tx
			.select({
				id: items.id,
				code: items.code,
				status: items.status,
				carrierId: items.carrierId,
				slotId: items.slotId
			})
			.from(items)
			.where(and(eq(items.id, itemId), eq(items.areaId, areaId)))
			.for('update');
		if (!it)
			return {
				ok: false,
				message: `${(await begriffeFuerBereich(areaId)).teil.ein} nicht gefunden.`
			};
		if (it.status === 'retired') return { ok: false, message: `${it.code} ist ausgesondert.` };
		if (it.carrierId === carrierId) return { ok: true, label: it.code, note: 'liegt schon darauf' };
		await tx
			.update(items)
			.set({ carrierId, slotId: null, updatedAt: sql`now()` })
			.where(eq(items.id, itemId));
		await tx.insert(itemEvents).values({
			areaId,
			itemId,
			kind: 'moved',
			fromCarrierId: it.carrierId,
			fromSlotId: it.slotId,
			toCarrierId: carrierId,
			personId: who.personId
		});
		return { ok: true, label: it.code };
	});
	return res;
}

/** Status eines Teils setzen (Status setzen). */
export async function setItemStatus(
	who: Who,
	areaId: string,
	itemId: string,
	status: string
): Promise<ItemResult> {
	if (!isUuid(itemId))
		return {
			ok: false,
			message: `${(await begriffeFuerBereich(areaId)).teil.ein} nicht gefunden.`
		};
	if (!ITEM_STATUSES.includes(status as ItemStatus))
		return { ok: false, message: 'Unbekannter Status.' };
	const res = await scoped(who.personId, async (tx): Promise<ItemResult> => {
		const [it] = await tx
			.select({ id: items.id, code: items.code, status: items.status })
			.from(items)
			.where(and(eq(items.id, itemId), eq(items.areaId, areaId)))
			.for('update');
		if (!it)
			return {
				ok: false,
				message: `${(await begriffeFuerBereich(areaId)).teil.ein} nicht gefunden.`
			};
		if (it.status === status) return { ok: true, label: it.code, note: 'Status war schon gesetzt' };
		await tx
			.update(items)
			.set({ status: status as ItemStatus, updatedAt: sql`now()` })
			.where(eq(items.id, itemId));
		await tx.insert(itemEvents).values({
			areaId,
			itemId,
			kind: 'status',
			details: { from: it.status, to: status },
			personId: who.personId
		});
		return { ok: true, label: it.code };
	});
	if (res.ok && !res.note) {
		await audit({
			category: 'admin',
			action: 'item.status_scanned',
			actorId: who.personId,
			areaId,
			entityType: 'item',
			entityId: itemId,
			details: { status },
			ip: who.ip
		});
	}
	return res;
}
