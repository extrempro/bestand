/**
 * Mengenartikel (Spec Kap. 1.2, 6.1): Bestand je Fach, Zu- und Abgang mit
 * Verlauf. Anlegen Bearbeiten und Bereichsverwaltung; buchen auch Transport.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { itemCode } from '../bereich.ts';
import { cleanLabel, searchKey, validLookup } from '../lager.ts';
import { audit } from './audit.ts';
import { scoped } from './db/index.ts';
import { itemTypes, locations, stockEvents, stockItems, stockLevels } from './db/schema.ts';
import { isUuid, withNames, type Errors, type Result, type Who } from './lager.ts';

const MAX_QTY = 1_000_000;

export async function createStockItem(
	who: Who,
	areaId: string,
	input: { typeId: string; title: string; unit: string; min: string }
): Promise<Result<{ id: string }>> {
	const errors: Errors = {};
	const title = cleanLabel(input.title, 121);
	const len = Array.from(title).length;
	if (len < 2 || len > 120) errors.title = 'Bezeichnung: 2 bis 120 Zeichen.';
	const unit = cleanLabel(input.unit, 21) || 'Stück';
	if (Array.from(unit).length > 20) errors.unit = 'Einheit: höchstens 20 Zeichen.';
	const minText = input.min.trim();
	const min = minText === '' ? null : /^\d{1,7}$/.test(minText) ? Number(minText) : NaN;
	if (Number.isNaN(min) || (min !== null && min > MAX_QTY))
		errors.min = 'Mindestbestand: ganze Zahl.';
	if (!isUuid(input.typeId)) errors.type = 'Bitte eine Art wählen.';
	if (Object.keys(errors).length) return { ok: false, errors };
	const res = await scoped(who.personId, async (tx) => {
		const [type] = await tx
			.select({
				prefix: itemTypes.codePrefix,
				separator: itemTypes.codeSeparator,
				digits: itemTypes.codeDigits
			})
			.from(itemTypes)
			.where(
				and(
					eq(itemTypes.id, input.typeId),
					eq(itemTypes.areaId, areaId),
					eq(itemTypes.active, true)
				)
			);
		if (!type) return null;
		const [{ n }] = (await tx.execute(
			sql`select bestand_next_number(${input.typeId}) as n`
		)) as unknown as { n: number }[];
		const code = itemCode(type.prefix, type.separator as '' | '-', type.digits, n);
		const [row] = await tx
			.insert(stockItems)
			.values({
				areaId,
				itemTypeId: input.typeId,
				code,
				searchKey: searchKey(code),
				title,
				unit,
				minQty: min
			})
			.returning({ id: stockItems.id });
		return row.id;
	});
	if (!res) return { ok: false, errors: { type: 'Bitte eine Art wählen.' } };
	await audit({
		category: 'admin',
		action: 'stock.created',
		actorId: who.personId,
		areaId,
		entityType: 'stock_item',
		entityId: res,
		ip: who.ip
	});
	return { ok: true, id: res };
}

export async function listStock(personId: string, areaId: string, q: string) {
	const key = q ? searchKey(q) : '';
	const like = q ? `%${cleanLabel(q, 60).replace(/[\\%_]/g, (c) => `\\${c}`)}%` : '';
	return scoped(personId, (tx) =>
		tx
			.select({
				id: stockItems.id,
				code: stockItems.code,
				title: stockItems.title,
				unit: stockItems.unit,
				min: stockItems.minQty,
				total: sql<number>`coalesce((select sum(l.qty) from stock_level l where l.stock_item_id = ${stockItems.id}), 0)::int`
			})
			.from(stockItems)
			.where(
				and(
					eq(stockItems.areaId, areaId),
					eq(stockItems.active, true),
					q
						? sql`(${stockItems.searchKey} like ${`${key}%`} or ${stockItems.title} ilike ${like})`
						: undefined
				)
			)
			.orderBy(asc(stockItems.code))
			.limit(500)
	);
}

export async function getStock(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const data = await scoped(personId, async (tx) => {
		const [it] = await tx
			.select({
				id: stockItems.id,
				code: stockItems.code,
				title: stockItems.title,
				unit: stockItems.unit,
				min: stockItems.minQty,
				type: itemTypes.name
			})
			.from(stockItems)
			.innerJoin(itemTypes, eq(itemTypes.id, stockItems.itemTypeId))
			.where(and(eq(stockItems.id, id), eq(stockItems.areaId, areaId)));
		if (!it) return null;
		const levels = await tx
			.select({ slotId: stockLevels.slotId, slot: locations.label, qty: stockLevels.qty })
			.from(stockLevels)
			.innerJoin(locations, eq(locations.id, stockLevels.slotId))
			.where(eq(stockLevels.stockItemId, id))
			.orderBy(asc(locations.sort), asc(locations.label));
		const events = await tx
			.select({
				at: stockEvents.at,
				delta: stockEvents.delta,
				slot: locations.label,
				note: stockEvents.note,
				personId: stockEvents.personId
			})
			.from(stockEvents)
			.innerJoin(locations, eq(locations.id, stockEvents.slotId))
			.where(eq(stockEvents.stockItemId, id))
			.orderBy(desc(stockEvents.id))
			.limit(50);
		return { item: it, levels, events };
	});
	if (!data) return null;
	return { ...data, events: await withNames(data.events) };
}

/** Zu- (delta > 0) oder Abgang (delta < 0) in einem Fach; Bestand nie unter 0. */
export async function bookStock(
	who: Who,
	areaId: string,
	id: string,
	input: { place: string; qty: string; direction: 'in' | 'out'; note: string }
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { qty: 'Mengenartikel nicht gefunden.' } };
	const qtyText = input.qty.trim();
	if (!/^\d{1,7}$/.test(qtyText) || Number(qtyText) === 0 || Number(qtyText) > MAX_QTY) {
		return { ok: false, errors: { qty: 'Menge: ganze Zahl größer 0.' } };
	}
	const place = input.place.trim();
	if (!validLookup(place)) return { ok: false, errors: { place: 'Bitte ein Fach angeben.' } };
	const delta = input.direction === 'out' ? -Number(qtyText) : Number(qtyText);
	const note = cleanLabel(input.note, 200) || null;
	const res = await scoped(who.personId, async (tx) => {
		const [it] = await tx
			.select({ id: stockItems.id })
			.from(stockItems)
			.where(
				and(eq(stockItems.id, id), eq(stockItems.areaId, areaId), eq(stockItems.active, true))
			);
		if (!it) return { errors: { qty: 'Mengenartikel nicht gefunden.' } as Errors };
		const [slot] = await tx
			.select({ id: locations.id, kind: locations.slotKind, active: locations.active })
			.from(locations)
			.where(
				and(
					eq(locations.areaId, areaId),
					eq(locations.kind, 'slot'),
					eq(locations.searchKey, searchKey(place))
				)
			);
		if (!slot) return { errors: { place: `Fach „${place}“ gibt es nicht.` } as Errors };
		if (!slot.active || !['stock', 'mixed'].includes(slot.kind ?? '')) {
			return { errors: { place: `Fach „${place}“ nimmt keine Mengenartikel auf.` } as Errors };
		}
		if (delta > 0) {
			await tx
				.insert(stockLevels)
				.values({ areaId, stockItemId: id, slotId: slot.id, qty: delta })
				.onConflictDoUpdate({
					target: [stockLevels.stockItemId, stockLevels.slotId],
					set: { qty: sql`${stockLevels.qty} + ${delta}` }
				});
		} else {
			const rows = await tx
				.update(stockLevels)
				.set({ qty: sql`${stockLevels.qty} + ${delta}` })
				.where(
					and(
						eq(stockLevels.stockItemId, id),
						eq(stockLevels.slotId, slot.id),
						sql`${stockLevels.qty} + ${delta} >= 0`
					)
				)
				.returning({ qty: stockLevels.qty });
			if (!rows.length) return { errors: { qty: 'So viel liegt in diesem Fach nicht.' } as Errors };
		}
		await tx
			.insert(stockEvents)
			.values({ areaId, stockItemId: id, slotId: slot.id, delta, note, personId: who.personId });
		return {};
	}).catch((err) => {
		const e = err as { code?: string; cause?: { code?: string } };
		if ((e.cause?.code ?? e.code) === '23514')
			return { errors: { qty: 'Bestand zu groß.' } as Errors };
		throw err;
	});
	if ('errors' in res && res.errors) return { ok: false, errors: res.errors };
	return { ok: true };
}
