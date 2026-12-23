/**
 * Merklisten (Etappe 4b, Spec Kap. 6.9): Teile, Träger und Mengenartikel merken,
 * eigene Listen je Bereich, für alle Rollen des Bereichs teilen, drucken,
 * „Transport anfragen“ für die Träger und Teile einer Liste. Rechte prüft die
 * Datenbank (RLS); Grenzen (50 Listen je Person und Bereich, 500 Einträge je
 * Liste) ebenfalls. Listen ohne Änderung seit 12 Monaten löscht der Worker.
 */
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { cleanLabel } from '../lager.ts';
import { AttemptLimiter } from './rate-limit.ts';
import { db, scoped } from './db/index.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import {
	carriers,
	catalogEntries,
	files,
	itemPhotos,
	items,
	locations,
	persons,
	stockItems,
	watchlistEntries,
	watchlists
} from './db/schema.ts';
import { isUuid, type Who } from './lager.ts';

export type EntryKind = 'teil' | 'traeger' | 'menge';
export const KEEP_MONTHS = 12;
/** Anlegen und Merken je Person: höchstens 120 in 10 Minuten (gegen Fluten) */
export const listLimiter = new AttemptLimiter({ limit: 120, windowMs: 10 * 60_000 });
export const DEFAULT_NAME = 'Merkliste';

export function cleanListName(raw: string): string | null {
	const v = cleanLabel(raw, 200);
	return v.length >= 1 && v.length <= 60 ? v : null;
}

function dbError(e: unknown): string | null {
	const err = e as { code?: string; message?: string; cause?: { code?: string; message?: string } };
	const code = err.code ?? err.cause?.code;
	const msg = `${err.message ?? ''} ${err.cause?.message ?? ''}`;
	if (code === '23514' && msg.includes('50 Merklisten'))
		return 'Höchstens 50 Merklisten je Bereich.';
	if (code === '23514' && msg.includes('500 Einträge')) return 'Höchstens 500 Einträge je Liste.';
	return null;
}

/** Eigene Listen und geteilte Listen anderer im Bereich. */
export async function listLists(personId: string, areaId: string) {
	const fields = {
		id: watchlists.id,
		name: watchlists.name,
		shared: watchlists.shared,
		ownerId: watchlists.ownerId,
		updatedAt: watchlists.updatedAt,
		// ausdrücklich qualifiziert: in Abfragen auf eine Tabelle schreibt Drizzle Spalten ohne Tabellennamen
		entries: sql<number>`(select count(*) from watchlist_entry e where e.watchlist_id = "watchlist"."id")::int`
	};
	// eigene höchstens 50 (Grenze), geteilte anderer getrennt, damit eigene nie herausfallen
	const [mine, shared] = await scoped(personId, (tx) =>
		Promise.all([
			tx
				.select(fields)
				.from(watchlists)
				.where(and(eq(watchlists.areaId, areaId), eq(watchlists.ownerId, personId)))
				.orderBy(desc(watchlists.updatedAt)),
			tx
				.select(fields)
				.from(watchlists)
				.where(and(eq(watchlists.areaId, areaId), sql`${watchlists.ownerId} <> ${personId}`))
				.orderBy(desc(watchlists.updatedAt))
				.limit(200)
		])
	);
	const names = await ownerNames(shared.map((r) => r.ownerId));
	return {
		mine: mine.map((r) => ({
			id: r.id,
			name: r.name,
			shared: r.shared,
			updatedAt: r.updatedAt,
			entries: r.entries
		})),
		shared: shared.map(({ ownerId, ...r }) => ({ ...r, owner: names.get(ownerId) ?? '–' }))
	};
}

/** Namen der Besitzerinnen geteilter Listen (Besitzer-Verbindung). */
async function ownerNames(ids: string[]) {
	const unique = [...new Set(ids)];
	if (!unique.length) return new Map<string, string>();
	const rows = await db
		.select({ id: persons.id, name: persons.displayName })
		.from(persons)
		.where(inArray(persons.id, unique));
	return new Map(rows.map((r) => [r.id, r.name]));
}

export async function createList(who: Who, areaId: string, rawName: string) {
	const name = cleanListName(rawName);
	if (!name)
		return { ok: false as const, message: 'Bitte einen Namen angeben (höchstens 60 Zeichen).' };
	try {
		const [r] = await scoped(who.personId, (tx) =>
			tx
				.insert(watchlists)
				.values({ areaId, ownerId: who.personId, name })
				.returning({ id: watchlists.id })
		);
		return { ok: true as const, id: r.id };
	} catch (e) {
		const m = dbError(e);
		if (m) return { ok: false as const, message: m };
		throw e;
	}
}

/** Liste mit Einträgen; null, wenn nicht sichtbar. */
export async function getList(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const B = await begriffeFuerBereich(areaId);
	return scoped(personId, async (tx) => {
		const [list] = await tx
			.select()
			.from(watchlists)
			.where(and(eq(watchlists.id, id), eq(watchlists.areaId, areaId)));
		if (!list) return null;
		const slot = alias(locations, 'slot');
		const itemSlot = alias(locations, 'item_slot');
		const itemCarrier = alias(carriers, 'item_carrier');
		const outside = alias(catalogEntries, 'outside');
		const entries = await tx
			.select({
				id: watchlistEntries.id,
				itemId: items.id,
				itemCode: items.code,
				itemTitle: items.title,
				itemPlace: sql<string | null>`coalesce(${itemCarrier.code}, ${itemSlot.label})`,
				carrierId: carriers.id,
				carrierCode: carriers.code,
				carrierPlace: sql<
					string | null
				>`coalesce(${slot.label}, ${outside.label}, ${carriers.outsideNote})`,
				stockId: stockItems.id,
				stockCode: stockItems.code,
				stockTitle: stockItems.title,
				stockTotal: sql<
					number | null
				>`(select sum(l.qty) from stock_level l where l.stock_item_id = ${stockItems.id})::int`,
				stockUnit: stockItems.unit
			})
			.from(watchlistEntries)
			.leftJoin(items, eq(items.id, watchlistEntries.itemId))
			.leftJoin(itemCarrier, eq(itemCarrier.id, items.carrierId))
			.leftJoin(itemSlot, eq(itemSlot.id, items.slotId))
			.leftJoin(carriers, eq(carriers.id, watchlistEntries.carrierId))
			.leftJoin(slot, eq(slot.id, carriers.slotId))
			.leftJoin(outside, eq(outside.id, carriers.outsidePlaceId))
			.leftJoin(stockItems, eq(stockItems.id, watchlistEntries.stockItemId))
			.where(eq(watchlistEntries.watchlistId, id))
			.orderBy(asc(watchlistEntries.addedAt))
			.limit(500);
		return {
			id: list.id,
			name: list.name,
			shared: list.shared,
			mine: list.ownerId === personId,
			ownerId: list.ownerId,
			updatedAt: list.updatedAt,
			entries: entries.map((e) =>
				e.itemId
					? {
							id: e.id,
							kind: 'teil' as const,
							targetId: e.itemId,
							code: e.itemCode!,
							title: e.itemTitle!,
							place: e.itemPlace ?? '–'
						}
					: e.carrierId
						? {
								id: e.id,
								kind: 'traeger' as const,
								targetId: e.carrierId,
								code: e.carrierCode!,
								title: B.traeger.ein,
								place: e.carrierPlace ?? '–'
							}
						: {
								id: e.id,
								kind: 'menge' as const,
								targetId: e.stockId!,
								code: e.stockCode!,
								title: e.stockTitle!,
								place: `Bestand ${e.stockTotal ?? 0} ${e.stockUnit ?? ''}`.trim()
							}
			)
		};
	});
}

export async function ownerName(ownerId: string) {
	return (await ownerNames([ownerId])).get(ownerId) ?? '–';
}

/**
 * Merken: in eine eigene Liste (oder, ohne Angabe, in die zuletzt geänderte
 * eigene bzw. eine neue „Merkliste“). Doppelte Einträge werden übergangen.
 */
export async function addEntry(
	who: Who,
	areaId: string,
	input: { listId: string; kind: EntryKind; targetId: string }
): Promise<
	{ ok: true; listId: string; listName: string; added: boolean } | { ok: false; message: string }
> {
	if (!isUuid(input.targetId) || !['teil', 'traeger', 'menge'].includes(input.kind))
		return { ok: false, message: 'Ungültige Eingabe.' };
	if (input.listId && !isUuid(input.listId)) return { ok: false, message: 'Liste nicht gefunden.' };
	try {
		return await scoped(who.personId, async (tx) => {
			// Ziel muss im Bereich sichtbar sein (RLS) – vor dem Anlegen einer Liste prüfen
			const target =
				input.kind === 'teil'
					? await tx
							.select({ id: items.id })
							.from(items)
							.where(and(eq(items.id, input.targetId), eq(items.areaId, areaId)))
					: input.kind === 'traeger'
						? await tx
								.select({ id: carriers.id })
								.from(carriers)
								.where(and(eq(carriers.id, input.targetId), eq(carriers.areaId, areaId)))
						: await tx
								.select({ id: stockItems.id })
								.from(stockItems)
								.where(
									and(
										eq(stockItems.id, input.targetId),
										eq(stockItems.areaId, areaId),
										eq(stockItems.active, true)
									)
								);
			if (!target.length) return { ok: false as const, message: 'Nicht gefunden.' };
			// gleiche Sperre wie der Trigger: parallel entsteht höchstens eine neue „Merkliste“
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtextextended(${'watchlist:' + who.personId + areaId}, 17))`
			);
			let list: { id: string; name: string } | undefined;
			if (input.listId) {
				[list] = await tx
					.select({ id: watchlists.id, name: watchlists.name })
					.from(watchlists)
					.where(
						and(
							eq(watchlists.id, input.listId),
							eq(watchlists.areaId, areaId),
							eq(watchlists.ownerId, who.personId)
						)
					)
					.for('update');
				if (!list) return { ok: false as const, message: 'Liste nicht gefunden.' };
			} else {
				[list] = await tx
					.select({ id: watchlists.id, name: watchlists.name })
					.from(watchlists)
					.where(and(eq(watchlists.areaId, areaId), eq(watchlists.ownerId, who.personId)))
					.orderBy(desc(watchlists.updatedAt))
					.limit(1)
					.for('update');
				if (!list)
					[list] = await tx
						.insert(watchlists)
						.values({ areaId, ownerId: who.personId, name: DEFAULT_NAME })
						.returning({ id: watchlists.id, name: watchlists.name });
			}
			const added = await tx
				.insert(watchlistEntries)
				.values({
					areaId,
					watchlistId: list.id,
					itemId: input.kind === 'teil' ? input.targetId : null,
					carrierId: input.kind === 'traeger' ? input.targetId : null,
					stockItemId: input.kind === 'menge' ? input.targetId : null
				})
				.onConflictDoNothing()
				.returning({ id: watchlistEntries.id });
			await tx
				.update(watchlists)
				.set({ updatedAt: sql`now()` })
				.where(eq(watchlists.id, list.id));
			return { ok: true as const, listId: list.id, listName: list.name, added: added.length > 0 };
		});
	} catch (e) {
		const m = dbError(e);
		if (m) return { ok: false, message: m };
		throw e;
	}
}

/** Eigene Listen im Bereich für die Auswahl beim Merken. */
export async function myLists(personId: string, areaId: string) {
	return scoped(personId, (tx) =>
		tx
			.select({ id: watchlists.id, name: watchlists.name })
			.from(watchlists)
			.where(and(eq(watchlists.areaId, areaId), eq(watchlists.ownerId, personId)))
			.orderBy(desc(watchlists.updatedAt))
			.limit(50)
	);
}

export async function removeEntry(who: Who, areaId: string, listId: string, entryId: string) {
	if (!isUuid(listId) || !isUuid(entryId)) return false;
	return scoped(who.personId, async (tx) => {
		const r = await tx
			.delete(watchlistEntries)
			.where(
				and(
					eq(watchlistEntries.id, entryId),
					eq(watchlistEntries.watchlistId, listId),
					eq(watchlistEntries.areaId, areaId)
				)
			)
			.returning({ id: watchlistEntries.id });
		if (r.length)
			await tx
				.update(watchlists)
				.set({ updatedAt: sql`now()` })
				.where(eq(watchlists.id, listId));
		return r.length > 0;
	});
}

export async function updateList(
	who: Who,
	areaId: string,
	listId: string,
	change: { name?: string; shared?: boolean }
) {
	if (!isUuid(listId)) return { ok: false as const, message: 'Liste nicht gefunden.' };
	const set: { name?: string; shared?: boolean } = {};
	if (change.name !== undefined) {
		const name = cleanListName(change.name);
		if (!name)
			return { ok: false as const, message: 'Bitte einen Namen angeben (höchstens 60 Zeichen).' };
		set.name = name;
	}
	if (change.shared !== undefined) set.shared = change.shared;
	const r = await scoped(who.personId, (tx) =>
		tx
			.update(watchlists)
			.set({ ...set, updatedAt: sql`now()` })
			.where(
				and(
					eq(watchlists.id, listId),
					eq(watchlists.areaId, areaId),
					eq(watchlists.ownerId, who.personId)
				)
			)
			.returning({ id: watchlists.id })
	);
	return r.length
		? { ok: true as const }
		: { ok: false as const, message: 'Liste nicht gefunden.' };
}

export async function deleteList(who: Who, areaId: string, listId: string) {
	if (!isUuid(listId)) return false;
	const r = await scoped(who.personId, (tx) =>
		tx
			.delete(watchlists)
			.where(
				and(
					eq(watchlists.id, listId),
					eq(watchlists.areaId, areaId),
					eq(watchlists.ownerId, who.personId)
				)
			)
			.returning({ id: watchlists.id })
	);
	return r.length > 0;
}

/** Listen ohne Änderung seit KEEP_MONTHS Monaten löschen (Worker, täglich). */
export async function deleteStaleLists(): Promise<number> {
	const r = await db
		.delete(watchlists)
		.where(lt(watchlists.updatedAt, sql`now() - ${`${KEEP_MONTHS} months`}::interval`));
	return (r as unknown as { count?: number }).count ?? 0;
}

/** Erstes fertiges Foto je Teil, für die Liste mit Fotos (RLS: nur lesbare Teile). */
export async function listPhotos(personId: string, areaId: string, itemIds: string[]) {
	if (!itemIds.length) return new Map<string, string>();
	const rows = await scoped(personId, (tx) =>
		tx
			.selectDistinctOn([itemPhotos.itemId], {
				itemId: itemPhotos.itemId,
				fileId: itemPhotos.fileId
			})
			.from(itemPhotos)
			.innerJoin(files, and(eq(files.id, itemPhotos.fileId), eq(files.status, 'ready')))
			.where(and(eq(itemPhotos.areaId, areaId), inArray(itemPhotos.itemId, itemIds)))
			.orderBy(itemPhotos.itemId, asc(itemPhotos.sort), asc(itemPhotos.createdAt))
	);
	return new Map(rows.map((r) => [r.itemId, r.fileId]));
}
