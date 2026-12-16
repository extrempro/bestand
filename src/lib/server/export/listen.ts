/**
 * Export der Listen als CSV (Spec Kap. 6.1): gleiche Filter und Rechte wie die
 * Liste, alles über scoped() (RLS je Bereich). Höchstens MAX_EXPORT_ROWS Zeilen;
 * darüber wird abgelehnt statt still gekürzt.
 */
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Cell } from '../../csv.ts';
import { cleanLabel, searchKey } from '../../lager.ts';
import {
	CONDITION_LABELS,
	ITEM_STATUS_LABELS,
	type AttributeValue,
	type Condition,
	type ItemStatus
} from '../../teile.ts';
import { begriffeFuerBereich } from '../begriffe.ts';
import { scoped } from '../db/index.ts';
import {
	attributeDefs,
	carriers,
	carrierTypes,
	catalogEntries,
	items,
	itemTypes,
	locations,
	stockItems,
	stockLevels
} from '../db/schema.ts';
import { filterWhere, type ItemFilter } from '../teile.ts';

export const MAX_EXPORT_ROWS = 50_000;
export const EXPORT_LISTS = ['teile', 'mengen', 'traeger'] as const;
export type ExportList = (typeof EXPORT_LISTS)[number];

export function isExportList(v: string): v is ExportList {
	return (EXPORT_LISTS as readonly string[]).includes(v);
}

export interface Table {
	header: string[];
	rows: Cell[][];
}

export class TooManyRows extends Error {}

function attrCell(v: AttributeValue | undefined): Cell {
	if (v === undefined) return null;
	if (typeof v === 'boolean') return v ? 'ja' : 'nein';
	return v;
}

export const ITEM_BATCH = 1000;

const itemHeader = (traeger: string) => [
	'Kennung',
	'Bezeichnung',
	'Art',
	'Größe',
	'Status',
	'Zustand',
	traeger,
	'Fach',
	'Wert (Euro)',
	'Ursprungsland',
	'Gewicht (kg)',
	'Schlagworte',
	'Prüfstatus'
];

/**
 * Plan für den Export der Teile: Merkmale des Bereichs (eigene Spalten) und die
 * IDs aller Treffer in Reihenfolge der Kennung (höchstens MAX_EXPORT_ROWS + 1).
 * Die Angaben kommen danach blockweise über den Primärschlüssel; eine Abfrage
 * mit LIMIT je Block würde wegen der Richtlinien jedes Mal alle Teile prüfen.
 */
export async function itemExportPlan(personId: string, areaId: string, f: ItemFilter) {
	const B = await begriffeFuerBereich(areaId);
	return scoped(personId, async (tx) => {
		const defs = await tx
			.select({ id: attributeDefs.id, name: attributeDefs.name })
			.from(attributeDefs)
			.where(and(eq(attributeDefs.areaId, areaId), eq(attributeDefs.active, true)))
			.orderBy(asc(attributeDefs.sort), asc(attributeDefs.name));
		const ids = (
			await tx
				.select({ id: items.id })
				.from(items)
				.where(filterWhere(areaId, f))
				.orderBy(asc(items.code))
				.limit(MAX_EXPORT_ROWS + 1)
		).map((r) => r.id);
		return {
			defs,
			ids,
			total: ids.length,
			header: [...itemHeader(B.traeger.ein), ...defs.map((d) => d.name), 'Notiz']
		};
	});
}

/**
 * Angaben zu einem Block von Teilen (höchstens ITEM_BATCH IDs aus dem Plan),
 * sortiert nach Kennung. Aus den Merkmalen nur die Schlüssel des Bereichs.
 */
export async function itemExportBatch(
	personId: string,
	areaId: string,
	defs: { id: string }[],
	ids: string[]
): Promise<Cell[][]> {
	const block = ids.slice(0, ITEM_BATCH);
	if (!block.length) return [];
	return scoped(personId, async (tx) => {
		const slot = alias(locations, 'slot');
		const carrierSlot = alias(locations, 'carrier_slot');
		const check = alias(catalogEntries, 'check_entry');
		const keys = defs.map((d) => d.id).join(',');
		const rows = await tx
			.select({
				code: items.code,
				title: items.title,
				type: itemTypes.name,
				size: items.size,
				status: items.status,
				condition: items.condition,
				carrier: carriers.code,
				carrierSlot: carrierSlot.label,
				slot: slot.label,
				value: items.valueCents,
				origin: items.originCountry,
				weight: items.weightGrams,
				tags: sql<
					string | null
				>`(select string_agg(t.label, ', ' order by t.label) from catalog_entry t where t.area_id = ${items.areaId} and t.id = any(${items.tagIds}))`,
				check: check.label,
				attributes: sql<
					Record<string, AttributeValue>
				>`(select coalesce(jsonb_object_agg(k, ${items.attributes} -> k), '{}'::jsonb) from unnest(string_to_array(${keys}, ',')) k where ${items.attributes} ? k)`,
				note: items.note
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.leftJoin(carriers, eq(carriers.id, items.carrierId))
			.leftJoin(carrierSlot, eq(carrierSlot.id, carriers.slotId))
			.leftJoin(slot, eq(slot.id, items.slotId))
			.leftJoin(check, eq(check.id, items.checkId))
			.where(and(eq(items.areaId, areaId), inArray(items.id, block)))
			.orderBy(asc(items.code));
		return rows.map((r) => [
			r.code,
			r.title,
			r.type,
			r.size,
			ITEM_STATUS_LABELS[r.status as ItemStatus],
			CONDITION_LABELS[r.condition as Condition],
			r.carrier,
			r.carrier ? r.carrierSlot : r.slot,
			r.value === null ? null : r.value / 100,
			r.origin,
			r.weight === null ? null : r.weight / 1000,
			r.tags,
			r.check,
			...defs.map((d) => attrCell(r.attributes[d.id])),
			r.note
		]);
	});
}

/** Alle Teile auf einmal (nur für Tests und kleine Mengen). */
export async function exportItems(personId: string, areaId: string, f: ItemFilter): Promise<Table> {
	const plan = await itemExportPlan(personId, areaId, f);
	if (plan.total > MAX_EXPORT_ROWS) throw new TooManyRows();
	const rows: Cell[][] = [];
	for (let i = 0; i < plan.ids.length; i += ITEM_BATCH)
		rows.push(
			...(await itemExportBatch(personId, areaId, plan.defs, plan.ids.slice(i, i + ITEM_BATCH)))
		);
	return { header: plan.header, rows };
}

/** Mengenartikel: eine Zeile je Fach mit Bestand, dazu Gesamtbestand und Mindestbestand. */
export async function exportStock(
	personId: string,
	areaId: string,
	q: string,
	under = false
): Promise<Table> {
	// Gleiche Suche wie die Liste (Kennung am Anfang oder Bezeichnung enthält)
	const key = q ? searchKey(q) : '';
	const like = q ? `%${cleanLabel(q, 60).replace(/[\\%_]/g, (c) => `\\${c}`)}%` : '';
	return scoped(personId, async (tx) => {
		const rows = await tx
			.select({
				code: stockItems.code,
				title: stockItems.title,
				unit: stockItems.unit,
				min: stockItems.minQty,
				slot: locations.label,
				qty: stockLevels.qty,
				total:
					sql<string>`coalesce((select sum(l.qty) from stock_level l where l.stock_item_id = ${stockItems.id}), 0)::bigint`.mapWith(
						Number
					)
			})
			.from(stockItems)
			.leftJoin(stockLevels, eq(stockLevels.stockItemId, stockItems.id))
			.leftJoin(locations, eq(locations.id, stockLevels.slotId))
			.where(
				and(
					eq(stockItems.areaId, areaId),
					eq(stockItems.active, true),
					q
						? key
							? sql`(${stockItems.searchKey} like ${`${key}%`} or ${stockItems.title} ilike ${like})`
							: sql`${stockItems.title} ilike ${like}`
						: undefined,
					under
						? sql`coalesce((select sum(l.qty) from stock_level l where l.stock_item_id = ${stockItems.id}), 0) < ${stockItems.minQty}`
						: undefined
				)
			)
			.orderBy(asc(stockItems.code), asc(locations.sort))
			.limit(MAX_EXPORT_ROWS + 1);
		if (rows.length > MAX_EXPORT_ROWS) throw new TooManyRows();
		return {
			header: [
				'Kennung',
				'Bezeichnung',
				'Einheit',
				'Fach',
				'Menge im Fach',
				'Gesamt',
				'Mindestbestand'
			],
			rows: rows.map((r) => [r.code, r.title, r.unit, r.slot, r.qty, r.total, r.min])
		};
	});
}

/** Träger mit Ort (Fach oder außerhalb) und Zahl der Teile darauf. */
export async function exportCarriers(
	personId: string,
	areaId: string,
	opts: { q?: string; where?: 'all' | 'store' | 'outside' }
): Promise<Table> {
	const B = await begriffeFuerBereich(areaId);
	const key = opts.q ? searchKey(opts.q) : '';
	return scoped(personId, async (tx) => {
		const rows = await tx
			.select({
				code: carriers.code,
				type: carrierTypes.name,
				slot: locations.label,
				outside: sql<string | null>`coalesce(${catalogEntries.label}, ${carriers.outsideNote})`,
				ready: carriers.ready,
				parts:
					sql<string>`(select count(*) from item i where i.carrier_id = ${carriers.id})`.mapWith(
						Number
					)
			})
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.leftJoin(locations, eq(locations.id, carriers.slotId))
			.leftJoin(catalogEntries, eq(catalogEntries.id, carriers.outsidePlaceId))
			.where(
				and(
					eq(carriers.areaId, areaId),
					eq(carriers.active, true),
					key ? sql`${carriers.searchKey} like ${`${key}%`}` : undefined,
					opts.where === 'store' ? sql`${carriers.slotId} is not null` : undefined,
					opts.where === 'outside' ? isNull(carriers.slotId) : undefined
				)
			)
			.orderBy(asc(carriers.code))
			.limit(MAX_EXPORT_ROWS + 1);
		if (rows.length > MAX_EXPORT_ROWS) throw new TooManyRows();
		return {
			header: [
				'Kennung',
				'Typ',
				'Fach',
				'Außerhalb',
				'Bereit zum Einlagern',
				`${B.teil.mehr} darauf`
			],
			rows: rows.map((r) => [
				r.code,
				r.type,
				r.slot,
				r.slot ? null : (r.outside ?? 'Ort offen'),
				r.ready ? 'ja' : 'nein',
				r.parts
			])
		};
	});
}
