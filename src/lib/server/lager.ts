/**
 * Lagermodell (Spec Kap. 6.2): Lagerblöcke, Flächen, Fächer, Trägertypen,
 * Träger, Ein- und Auslagern, Auslastung. Alle Abfragen laufen über scoped():
 * Die Datenbank trennt die Bereiche und prüft die Rolle (RLS). Die Route
 * prüft vorher die Tätigkeit (requireArea).
 */
import { ohneNamen } from './anfrage.ts';
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
	acceptsCarriers,
	checkScheme,
	cleanLabel,
	LIMITS,
	searchKey,
	slotLabel,
	SLOT_KINDS,
	type NumberScheme,
	validLookup,
	type SlotKind
} from '../lager.ts';
import { der, gross, kein } from '../begriffe.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { db, scoped, type ScopedTx } from './db/index.ts';
import {
	carrierMovements,
	carriers,
	carrierTypes,
	catalogEntries,
	items,
	itemTypes,
	locationAliases,
	locations,
	persons,
	slotCarrierTypes,
	stockItems,
	stockLevels,
	transportLines,
	transports
} from './db/schema.ts';

/** Übergeordneter Lagerblock bzw. Fläche eines Fachs (eigener Name in Abfragen) */
const parentLoc = alias(locations, 'parent_location');

export interface Who {
	personId: string;
	ip: string;
}

export type Errors = Record<string, string>;
export type Result<T = object> = ({ ok: true } & T) | { ok: false; errors: Errors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const ALIAS_DAYS = 90;

const cleanText = (v: string, max: number) => cleanLabel(v, max);

/** Verletzung eines eindeutigen Index (gleichzeitige Anfragen) */
function isUniqueViolation(err: unknown): boolean {
	const e = err as { code?: string; cause?: { code?: string } };
	return e?.code === '23505' || e?.cause?.code === '23505';
}

/**
 * Sperre je Fach bis zum Ende der Transaktion (Advisory Lock), immer in
 * derselben Reihenfolge, damit sich zwei Buchungen nicht gegenseitig blockieren.
 */
async function lockSlots(tx: ScopedTx, ids: string[]) {
	for (const id of [...ids].sort()) {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 7))`);
	}
}

// ---------------------------------------------------------------------------
// Übersicht und Auslastung
// ---------------------------------------------------------------------------

export interface Usage {
	total: number;
	carriers: number;
	locked: number;
	parts: number;
	free: number;
	overbooked: number;
}

/** Belegung je Fach in halben Plätzen (Träger nur in Fächern mit Trägern). */
async function slotUsage(tx: ScopedTx, areaId: string) {
	return tx
		.select({
			id: locations.id,
			parentId: locations.parentId,
			level: locations.level,
			row: locations.row,
			capacity: locations.capacityHalves,
			kind: locations.slotKind,
			active: locations.active,
			used: sql<number>`coalesce(sum(${carrierTypes.sizeHalves}), 0)::int`
		})
		.from(locations)
		.leftJoin(carriers, and(eq(carriers.slotId, locations.id), eq(carriers.active, true)))
		.leftJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
		.where(and(eq(locations.areaId, areaId), eq(locations.kind, 'slot')))
		.groupBy(locations.id);
}

type SlotUsageRow = Awaited<ReturnType<typeof slotUsage>>[number];

function sumUsage(rows: SlotUsageRow[]): Usage {
	const u: Usage = { total: 0, carriers: 0, locked: 0, parts: 0, free: 0, overbooked: 0 };
	for (const r of rows) {
		const cap = r.capacity ?? 0;
		u.total += cap;
		if (!r.active || r.kind === 'locked') {
			u.locked += cap;
			continue;
		}
		if (r.kind === 'parts' || r.kind === 'stock') {
			// Lose Teile und Mengenartikel: belegt, solange Teile da sind (ab Etappe 2);
			// bis dahin als „für Teile vorgesehen“ gezählt, nicht als frei für Träger
			u.parts += cap;
			continue;
		}
		const used = Math.min(cap, r.used);
		u.carriers += used;
		u.free += cap - used;
		if (r.used > cap) u.overbooked += 1;
	}
	return u;
}

export interface StorageSummary {
	id: string;
	kind: 'block' | 'surface';
	label: string;
	site: string | null;
	scheme: NumberScheme | null;
	slots: number;
	usage: Usage;
	levels: { level: number | null; usage: Usage }[];
}

export async function listStorage(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const parents = await tx
			.select({
				id: locations.id,
				kind: locations.kind,
				label: locations.label,
				site: locations.site,
				scheme: locations.scheme
			})
			.from(locations)
			.where(and(eq(locations.areaId, areaId), inArray(locations.kind, ['block', 'surface'])))
			.orderBy(asc(locations.sort), asc(locations.label));
		const usage = await slotUsage(tx, areaId);
		const summaries: StorageSummary[] = parents.map((p) => {
			const own = usage.filter((u) => u.parentId === p.id);
			const levels = [...new Set(own.map((u) => u.level))].sort((a, b) => (b ?? 0) - (a ?? 0));
			return {
				id: p.id,
				kind: p.kind as 'block' | 'surface',
				label: p.label,
				site: p.site,
				scheme: p.scheme,
				slots: own.length,
				usage: sumUsage(own),
				levels:
					p.kind === 'block'
						? levels.map((l) => ({ level: l, usage: sumUsage(own.filter((u) => u.level === l)) }))
						: []
			};
		});
		return { summaries, total: sumUsage(usage) };
	});
}

/**
 * Zusätze für die Lager-Übersicht (Spec Kap. 6.4): Inhalt der Lagerorte ohne Träger-Plätze
 * (lose Teile, Mengenartikel, Mengenartikel unter Mindestbestand), Träger im Lager und
 * Träger auf bestätigten, noch nicht erledigten Transporten. Alles im Bereich (RLS).
 */
export async function storageOverview(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const slot = alias(locations, 'slot');
		const teile = await tx
			.select({ parentId: slot.parentId, n: sql<number>`count(*)::int` })
			.from(items)
			.innerJoin(slot, eq(slot.id, items.slotId))
			.where(and(eq(items.areaId, areaId), sql`${items.status} <> 'retired'`))
			.groupBy(slot.parentId);
		const mengen = await tx
			.select({
				parentId: slot.parentId,
				n: sql<number>`count(distinct ${stockLevels.stockItemId})::int`
			})
			.from(stockLevels)
			.innerJoin(slot, eq(slot.id, stockLevels.slotId))
			.where(and(eq(stockLevels.areaId, areaId), gt(stockLevels.qty, 0)))
			.groupBy(slot.parentId);
		// unter Mindestbestand: Summe über alle Fächer < Minimum; gezählt bei jedem Lagerort,
		// in dem der Mengenartikel liegt
		const unterMin = await tx
			.select({
				parentId: slot.parentId,
				n: sql<number>`count(distinct ${stockItems.id})::int`
			})
			.from(stockItems)
			.innerJoin(stockLevels, eq(stockLevels.stockItemId, stockItems.id))
			.innerJoin(slot, eq(slot.id, stockLevels.slotId))
			.where(
				and(
					eq(stockItems.areaId, areaId),
					sql`${stockItems.minQty} is not null`,
					sql`(select coalesce(sum(x.qty), 0) from stock_level x where x.stock_item_id = ${stockItems.id}) < ${stockItems.minQty}`
				)
			)
			.groupBy(slot.parentId);
		const [imLager] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(carriers)
			.where(
				and(
					eq(carriers.areaId, areaId),
					eq(carriers.active, true),
					sql`${carriers.slotId} is not null`
				)
			);
		const [unterwegs] = await tx
			.select({ n: sql<number>`count(distinct ${transportLines.carrierId})::int` })
			.from(transportLines)
			.innerJoin(transports, eq(transports.id, transportLines.transportId))
			.innerJoin(carriers, eq(carriers.id, transportLines.carrierId))
			.where(
				and(
					eq(transportLines.areaId, areaId),
					eq(carriers.active, true),
					eq(transports.status, 'confirmed'),
					isNull(transportLines.doneAt),
					sql`${transportLines.carrierId} is not null`
				)
			);
		const proOrt = new Map<string, { teile: number; mengen: number; unterMin: number }>();
		const eintrag = (id: string | null) => {
			if (!id) return null;
			let e = proOrt.get(id);
			if (!e) proOrt.set(id, (e = { teile: 0, mengen: 0, unterMin: 0 }));
			return e;
		};
		for (const r of teile) {
			const e = eintrag(r.parentId);
			if (e) e.teile = r.n;
		}
		for (const r of mengen) {
			const e = eintrag(r.parentId);
			if (e) e.mengen = r.n;
		}
		for (const r of unterMin) {
			const e = eintrag(r.parentId);
			if (e) e.unterMin = r.n;
		}
		return {
			inhalt: Object.fromEntries(proOrt),
			imLager: imLager?.n ?? 0,
			unterwegs: unterwegs?.n ?? 0
		};
	});
}

export async function carrierStats(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const types = await tx
			.select()
			.from(carrierTypes)
			.where(eq(carrierTypes.areaId, areaId))
			.orderBy(desc(carrierTypes.sizeHalves), asc(carrierTypes.name));
		const rows = await tx
			.select({
				typeId: carriers.carrierTypeId,
				inStore: sql<number>`count(*) filter (where ${carriers.slotId} is not null)::int`,
				outside: sql<number>`count(*) filter (where ${carriers.slotId} is null and not ${carriers.ready})::int`,
				ready: sql<number>`count(*) filter (where ${carriers.slotId} is null and ${carriers.ready})::int`,
				total: sql<number>`count(*)::int`
			})
			.from(carriers)
			.where(and(eq(carriers.areaId, areaId), eq(carriers.active, true)))
			.groupBy(carriers.carrierTypeId);
		// Freie Plätze je Trägertyp: Fächer, die Träger aufnehmen und den Typ zulassen
		const usage = await slotUsage(tx, areaId);
		const allowed = await tx
			.select()
			.from(slotCarrierTypes)
			.where(eq(slotCarrierTypes.areaId, areaId));
		const allowedBySlot = new Map<string, Set<string>>();
		for (const a of allowed) {
			const set = allowedBySlot.get(a.slotId) ?? new Set();
			set.add(a.carrierTypeId);
			allowedBySlot.set(a.slotId, set);
		}
		return types.map((t) => {
			const r = rows.find((x) => x.typeId === t.id);
			let fits = 0;
			for (const u of usage) {
				if (!u.active || !u.kind || !acceptsCarriers(u.kind as SlotKind)) continue;
				const only = allowedBySlot.get(u.id);
				if (only && !only.has(t.id)) continue;
				fits += Math.floor(Math.max(0, (u.capacity ?? 0) - u.used) / t.sizeHalves);
			}
			return {
				id: t.id,
				name: t.name,
				sizeHalves: t.sizeHalves,
				maxLoadKg: t.maxLoadKg,
				innerDims: t.innerDims,
				outerDims: t.outerDims,
				total: r?.total ?? 0,
				inStore: r?.inStore ?? 0,
				outside: r?.outside ?? 0,
				ready: r?.ready ?? 0,
				fits
			};
		});
	});
}

// ---------------------------------------------------------------------------
// Lagerblock und Fläche anlegen
// ---------------------------------------------------------------------------

export interface BlockInput {
	label: string;
	site: string;
	scheme: NumberScheme;
	capacityHalves: number;
	slotKind: SlotKind;
	/** Ebenen (von unten), die eine andere Art bekommen, z. B. unterste „gemischt“ */
	bottomKind: SlotKind | null;
}

export function previewLabels(s: NumberScheme): string[] {
	const out: string[] = [];
	const levelTop = s.levels;
	for (const [r, l, p] of [
		[1, 1, 1],
		[1, 1, Math.min(2, s.places)],
		[1, Math.min(2, levelTop), 1],
		[s.rows, levelTop, s.places]
	]) {
		const label = slotLabel(s, r, l, p);
		if (!out.includes(label)) out.push(label);
	}
	return out;
}

export async function createBlock(
	who: Who,
	areaId: string,
	input: BlockInput
): Promise<Result<{ id: string }>> {
	const errors: Errors = {};
	const label = cleanText(input.label, 40);
	if (label.length < 1) errors.label = 'Bitte eine Bezeichnung.';
	const problems = checkScheme(input.scheme);
	if (problems.length) errors.scheme = problems.join(' ');
	if (
		!Number.isInteger(input.capacityHalves) ||
		input.capacityHalves < 1 ||
		input.capacityHalves > 8
	) {
		errors.capacity = 'Fassung: 1 bis 8 halbe Plätze.';
	}
	if (!SLOT_KINDS.includes(input.slotKind)) errors.slotKind = 'Bitte eine Art wählen.';
	if (input.bottomKind && !SLOT_KINDS.includes(input.bottomKind))
		errors.bottomKind = 'Ungültige Art.';
	if (Object.keys(errors).length) return { ok: false, errors };

	const s = input.scheme;
	const slots: (typeof locations.$inferInsert)[] = [];
	const labels = new Set<string>();
	const keySet = new Map<string, string>();
	let sort = 0;
	for (let r = 1; r <= s.rows; r++) {
		for (let l = 1; l <= s.levels; l++) {
			for (let p = 1; p <= s.places; p++) {
				const slot = slotLabel(s, r, l, p);
				const key = searchKey(slot);
				if (keySet.has(key)) {
					return {
						ok: false,
						errors: {
							scheme: `„${slot}“ wäre beim Scannen nicht von „${keySet.get(key)}“ zu unterscheiden. Bitte mehr Stellen oder Trennzeichen wählen.`
						}
					};
				}
				keySet.set(key, slot);
				labels.add(slot);
				slots.push({
					areaId,
					kind: 'slot',
					label: slot,
					searchKey: searchKey(slot),
					row: r,
					level: l,
					place: p,
					capacityHalves: input.capacityHalves,
					slotKind: l === 1 && input.bottomKind ? input.bottomKind : input.slotKind,
					sort: sort++
				});
			}
		}
	}
	const id = await scoped(who.personId, async (tx) => {
		const clash = await existingKeys(tx, areaId, [...keySet.keys()]);
		if (clash.length) return { clash } as const;
		const [block] = await tx
			.insert(locations)
			.values({
				areaId,
				kind: 'block',
				label,
				searchKey: searchKey(label),
				site: cleanText(input.site, 40) || null,
				scheme: s
			})
			.returning({ id: locations.id });
		for (let i = 0; i < slots.length; i += 500) {
			await tx
				.insert(locations)
				.values(slots.slice(i, i + 500).map((x) => ({ ...x, parentId: block.id })));
		}
		return { id: block.id } as const;
	}).catch((err) => {
		if (isUniqueViolation(err)) return { clash: ['(gerade gleichzeitig angelegt)'] } as const;
		throw err;
	});
	if (id.clash) {
		return {
			ok: false,
			errors: {
				scheme: `Diese Bezeichnungen gibt es im Bereich schon: ${id.clash.slice(0, 5).join(', ')}${id.clash.length > 5 ? ' …' : ''}`
			}
		};
	}
	await audit({
		category: 'admin',
		action: 'storage.block_created',
		actorId: who.personId,
		areaId,
		entityType: 'location',
		entityId: id.id,
		details: { slots: slots.length },
		ip: who.ip
	});
	return { ok: true, id: id.id };
}

/**
 * Bezeichnungen, die es im Bereich als Fach oder als noch gültiger alter
 * Name schon gibt (Scan und Suche sollen genau ein Fach finden).
 */
async function existingKeys(
	tx: ScopedTx,
	areaId: string,
	keys: string[],
	exceptSlotId?: string
): Promise<string[]> {
	if (!keys.length) return [];
	const rows = await tx
		.select({ label: locations.label })
		.from(locations)
		.where(
			and(
				eq(locations.areaId, areaId),
				eq(locations.kind, 'slot'),
				inArray(locations.searchKey, keys)
			)
		);
	const old = await tx
		.select({ label: locationAliases.label })
		.from(locationAliases)
		.where(
			and(
				eq(locationAliases.areaId, areaId),
				inArray(locationAliases.searchKey, keys),
				gt(locationAliases.validUntil, sql`now()`),
				exceptSlotId ? sql`${locationAliases.locationId} <> ${exceptSlotId}` : undefined
			)
		);
	return [...rows.map((r) => r.label), ...old.map((r) => `${r.label} (früherer Name)`)];
}

export async function createSurface(
	who: Who,
	areaId: string,
	input: {
		label: string;
		site: string;
		fields: string[];
		capacityHalves: number;
		slotKind: SlotKind;
	}
): Promise<Result<{ id: string }>> {
	const errors: Errors = {};
	const label = cleanText(input.label, 40);
	if (!label) errors.label = 'Bitte eine Bezeichnung.';
	const fields = input.fields.map((f) => cleanText(f, 30)).filter(Boolean);
	if (fields.length < 1 || fields.length > 200)
		errors.fields = 'Bitte 1 bis 200 Felder, eins je Zeile.';
	const keys = fields.map(searchKey);
	if (keys.some((k) => !k)) errors.fields = 'Jedes Feld braucht Buchstaben oder Ziffern.';
	if (new Set(keys).size !== keys.length) errors.fields = 'Feldnamen kommen doppelt vor.';
	if (
		!Number.isInteger(input.capacityHalves) ||
		input.capacityHalves < 1 ||
		input.capacityHalves > 8
	) {
		errors.capacity = 'Fassung: 1 bis 8 halbe Plätze.';
	}
	if (!SLOT_KINDS.includes(input.slotKind)) errors.slotKind = 'Bitte eine Art wählen.';
	if (Object.keys(errors).length) return { ok: false, errors };

	const res = await scoped(who.personId, async (tx) => {
		const clash = await existingKeys(tx, areaId, keys);
		if (clash.length) return { clash } as const;
		const [surface] = await tx
			.insert(locations)
			.values({
				areaId,
				kind: 'surface',
				label,
				searchKey: searchKey(label),
				site: cleanText(input.site, 40) || null
			})
			.returning({ id: locations.id });
		await tx.insert(locations).values(
			fields.map((f, i) => ({
				areaId,
				kind: 'slot' as const,
				parentId: surface.id,
				label: f,
				searchKey: keys[i],
				place: i + 1,
				capacityHalves: input.capacityHalves,
				slotKind: input.slotKind,
				sort: i
			}))
		);
		return { id: surface.id } as const;
	}).catch((err) => {
		if (isUniqueViolation(err)) return { clash: ['(gerade gleichzeitig angelegt)'] } as const;
		throw err;
	});
	if (res.clash) {
		return {
			ok: false,
			errors: { fields: `Diese Bezeichnungen gibt es im Bereich schon: ${res.clash.join(', ')}` }
		};
	}
	await audit({
		category: 'admin',
		action: 'storage.surface_created',
		actorId: who.personId,
		areaId,
		entityType: 'location',
		entityId: res.id,
		details: { fields: fields.length },
		ip: who.ip
	});
	return { ok: true, id: res.id };
}

// ---------------------------------------------------------------------------
// Lagerblock bzw. Fläche ansehen, Fächer bearbeiten
// ---------------------------------------------------------------------------

export async function getStorage(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	return scoped(personId, async (tx) => {
		const [parent] = await tx
			.select()
			.from(locations)
			.where(
				and(
					eq(locations.id, id),
					eq(locations.areaId, areaId),
					inArray(locations.kind, ['block', 'surface'])
				)
			);
		if (!parent) return null;
		const usage = new Map(
			(await slotUsage(tx, areaId)).filter((u) => u.parentId === id).map((u) => [u.id, u])
		);
		const slots = await tx
			.select({
				id: locations.id,
				label: locations.label,
				row: locations.row,
				level: locations.level,
				place: locations.place,
				capacity: locations.capacityHalves,
				kind: locations.slotKind,
				active: locations.active
			})
			.from(locations)
			.where(eq(locations.parentId, id))
			.orderBy(asc(locations.sort));
		const inSlots = await tx
			.select({ code: carriers.code, slotId: carriers.slotId, size: carrierTypes.sizeHalves })
			.from(carriers)
			.innerJoin(locations, eq(locations.id, carriers.slotId))
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(and(eq(locations.parentId, id), eq(carriers.active, true)))
			.orderBy(asc(carriers.code));
		return {
			parent: {
				id: parent.id,
				kind: parent.kind,
				label: parent.label,
				site: parent.site,
				scheme: parent.scheme
			},
			slots: slots.map((s) => ({
				...s,
				used: usage.get(s.id)?.used ?? 0,
				carriers: inSlots
					.filter((c) => c.slotId === s.id)
					.map((c) => ({ code: c.code, size: c.size }))
			})),
			usage: sumUsage([...usage.values()])
		};
	});
}

export async function getSlot(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const data = await scoped(personId, async (tx) => {
		const [slot] = await tx
			.select()
			.from(locations)
			.where(and(eq(locations.id, id), eq(locations.areaId, areaId), eq(locations.kind, 'slot')));
		if (!slot || !slot.parentId) return null;
		const [parent] = await tx
			.select({ id: locations.id, kind: locations.kind, label: locations.label })
			.from(locations)
			.where(eq(locations.id, slot.parentId));
		const inSlot = await tx
			.select({
				id: carriers.id,
				code: carriers.code,
				type: carrierTypes.name,
				size: carrierTypes.sizeHalves
			})
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(and(eq(carriers.slotId, id), eq(carriers.active, true)))
			.orderBy(asc(carriers.code));
		const allowed = await tx
			.select({ id: carrierTypes.id, name: carrierTypes.name })
			.from(slotCarrierTypes)
			.innerJoin(carrierTypes, eq(carrierTypes.id, slotCarrierTypes.carrierTypeId))
			.where(eq(slotCarrierTypes.slotId, id));
		const types = await tx
			.select({ id: carrierTypes.id, name: carrierTypes.name })
			.from(carrierTypes)
			.where(and(eq(carrierTypes.areaId, areaId), eq(carrierTypes.active, true)))
			.orderBy(asc(carrierTypes.name));
		const aliases = await tx
			.select({ label: locationAliases.label, validUntil: locationAliases.validUntil })
			.from(locationAliases)
			.where(and(eq(locationAliases.locationId, id), gt(locationAliases.validUntil, sql`now()`)));
		const moves = await tx
			.select({
				at: carrierMovements.at,
				code: carriers.code,
				carrierId: carrierMovements.carrierId,
				fromSlotId: carrierMovements.fromSlotId,
				toSlotId: carrierMovements.toSlotId,
				note: sql<
					string | null
				>`coalesce((select label from catalog_entry c where c.id = ${carrierMovements.toPlaceId}), ${carrierMovements.note})`,
				personId: carrierMovements.personId
			})
			.from(carrierMovements)
			.innerJoin(carriers, eq(carriers.id, carrierMovements.carrierId))
			.where(or(eq(carrierMovements.fromSlotId, id), eq(carrierMovements.toSlotId, id)))
			.orderBy(desc(carrierMovements.id))
			.limit(30);
		return { slot, parent, inSlot, allowed, types, aliases, moves };
	});
	if (!data) return null;
	return { ...data, moves: await withNames(data.moves) };
}

/**
 * Inhalt eines Fachs für die Leiste der Regalansicht: Gegenstände je Träger, lose Gegenstände
 * und Mengenartikel im Fach, ohne Ausgesonderte. Dazu die ersten MAX_LISTED je Träger bzw.
 * lose mit Kennung und Bezeichnung (seit 0.72.0), damit niemand erst den Träger öffnen muss.
 */
export const MAX_LISTED = 30;
export interface Listed {
	id: string;
	code: string;
	title: string;
}

export async function slotContents(
	personId: string,
	areaId: string,
	slotId: string,
	carrierIds: string[]
) {
	if (!isUuid(slotId))
		return { jeTraeger: {}, teile: 0, mengen: 0, listen: {} as Record<string, Listed[]> };
	const ids = carrierIds.filter(isUuid);
	return scoped(personId, async (tx) => {
		// nur Träger, die wirklich in diesem Fach stehen
		const jeTraeger = ids.length
			? await tx
					.select({ id: items.carrierId, n: sql<number>`count(*)::int` })
					.from(items)
					.innerJoin(carriers, eq(carriers.id, items.carrierId))
					.where(
						and(
							eq(items.areaId, areaId),
							inArray(items.carrierId, ids),
							eq(carriers.slotId, slotId),
							sql`${items.status} <> 'retired'`
						)
					)
					.groupBy(items.carrierId)
			: [];
		const [lose] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(items)
			.where(
				and(eq(items.areaId, areaId), eq(items.slotId, slotId), sql`${items.status} <> 'retired'`)
			);
		const [mengen] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(stockLevels)
			.where(
				and(eq(stockLevels.areaId, areaId), eq(stockLevels.slotId, slotId), gt(stockLevels.qty, 0))
			);
		// je Träger bzw. lose (Schlüssel „lose“) nach Kennung, höchstens MAX_LISTED
		const ranked = tx
			.select({
				id: items.id,
				code: items.code,
				title: items.title,
				carrierId: items.carrierId,
				rank: sql<number>`row_number() over (partition by ${items.carrierId} order by ${items.code})`.as(
					'rank'
				)
			})
			.from(items)
			.leftJoin(carriers, eq(carriers.id, items.carrierId))
			.where(
				and(
					eq(items.areaId, areaId),
					ne(items.status, 'retired'),
					ids.length
						? or(
								eq(items.slotId, slotId),
								and(inArray(items.carrierId, ids), eq(carriers.slotId, slotId))
							)
						: eq(items.slotId, slotId)
				)
			)
			.as('ranked');
		const listen: Record<string, Listed[]> = {};
		for (const { carrierId, id, code, title } of await tx
			.select()
			.from(ranked)
			.where(lte(ranked.rank, MAX_LISTED))
			.orderBy(asc(ranked.code)))
			(listen[carrierId ?? 'lose'] ??= []).push({ id, code, title });
		return {
			listen,
			jeTraeger: Object.fromEntries(jeTraeger.map((r) => [r.id!, r.n])) as Record<string, number>,
			teile: lose?.n ?? 0,
			mengen: mengen?.n ?? 0
		};
	});
}

/** Lose Gegenstände in einem Fach (ohne Ausgesonderte), höchstens `limit` – für die Fachseite. */
export async function itemsInSlot(personId: string, areaId: string, slotId: string, limit = 50) {
	if (!isUuid(slotId)) return [];
	return scoped(personId, (tx) =>
		tx
			.select({ id: items.id, code: items.code, title: items.title })
			.from(items)
			.where(
				and(eq(items.areaId, areaId), eq(items.slotId, slotId), sql`${items.status} <> 'retired'`)
			)
			.orderBy(asc(items.code))
			.limit(limit)
	);
}

/** Namen der handelnden Personen (Besitzer-Verbindung: die App-Rolle liest keine Personen). */
export async function withNames<T extends { personId: string | null }>(rows: T[]) {
	// Gäste sehen keine Namen (seit 0.62.0)
	const ids = ohneNamen()
		? []
		: [...new Set(rows.map((r) => r.personId).filter((x): x is string => !!x))];
	const names = ids.length
		? await db
				.select({ id: persons.id, name: persons.displayName })
				.from(persons)
				.where(inArray(persons.id, ids))
		: [];
	const map = new Map(names.map((n) => [n.id, n.name]));
	return rows.map(({ personId, ...r }) => ({
		...r,
		person: personId ? (map.get(personId) ?? '–') : '–'
	}));
}

export interface SlotChange {
	slotKind?: SlotKind;
	capacityHalves?: number;
	/** null = nicht ändern; [] = alle Typen zulässig */
	allowedTypeIds?: string[] | null;
	active?: boolean;
}

/**
 * Fächer gemeinsam ändern (Mehrfachauswahl). Fächer mit Trägern lassen sich
 * nicht auf eine Art ohne Träger umstellen oder sperren.
 */
export async function updateSlots(
	who: Who,
	areaId: string,
	slotIds: string[],
	change: SlotChange
): Promise<Result<{ count: number }>> {
	const ids = [...new Set(slotIds.filter(isUuid))].slice(0, LIMITS.slots);
	if (!ids.length) return { ok: false, errors: { auswahl: 'Bitte mindestens ein Fach wählen.' } };
	if (change.slotKind && !SLOT_KINDS.includes(change.slotKind)) {
		return { ok: false, errors: { slotKind: 'Ungültige Art.' } };
	}
	if (
		change.capacityHalves !== undefined &&
		(!Number.isInteger(change.capacityHalves) ||
			change.capacityHalves < 1 ||
			change.capacityHalves > 8)
	) {
		return { ok: false, errors: { capacity: 'Fassung: 1 bis 8 halbe Plätze.' } };
	}
	const res = await scoped(who.personId, async (tx) => {
		await lockSlots(tx, ids);
		const found = await tx
			.select({ id: locations.id })
			.from(locations)
			.where(
				and(eq(locations.areaId, areaId), eq(locations.kind, 'slot'), inArray(locations.id, ids))
			);
		if (found.length !== ids.length) return { error: 'Einige Fächer gibt es nicht (mehr).' };
		const busy = await tx
			.select({
				label: locations.label,
				typeId: carriers.carrierTypeId,
				size: carrierTypes.sizeHalves,
				slotId: carriers.slotId
			})
			.from(carriers)
			.innerJoin(locations, eq(locations.id, carriers.slotId))
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(and(inArray(carriers.slotId, ids), eq(carriers.active, true)));
		const labelsOf = (rows: typeof busy) =>
			[...new Set(rows.map((b) => b.label))].slice(0, 5).join(', ');
		// Fassung nicht unter die Belegung senken (sonst überbelegt ohne Rückfrage)
		if (change.capacityHalves !== undefined) {
			const used = new Map<string, number>();
			for (const b of busy) used.set(b.slotId!, (used.get(b.slotId!) ?? 0) + b.size);
			const zuKlein = busy.filter((b) => (used.get(b.slotId!) ?? 0) > change.capacityHalves!);
			if (zuKlein.length) {
				return {
					error: `Diese Fächer sind dafür zu voll belegt: ${labelsOf(zuKlein)}. Erst ${(await begriffeFuerBereich(areaId)).traeger.mehr} auslagern.`
				};
			}
		}
		// Keine Typen ausschließen, die gerade im Fach stehen
		if (change.allowedTypeIds && change.allowedTypeIds.length) {
			const passt = new Set(change.allowedTypeIds);
			const ausgeschlossen = busy.filter((b) => !passt.has(b.typeId));
			if (ausgeschlossen.length) {
				return {
					error: `In diesen Fächern stehen ${(await begriffeFuerBereich(areaId)).traeger.mehr} eines anderen Typs: ${labelsOf(ausgeschlossen)}.`
				};
			}
		}
		const noCarriers =
			(change.slotKind && !acceptsCarriers(change.slotKind)) || change.active === false;
		if (noCarriers && busy.length) {
			return {
				error: `In diesen Fächern stehen noch ${(await begriffeFuerBereich(areaId)).traeger.mehr}: ${labelsOf(busy)}`
			};
		}
		if (change.allowedTypeIds && change.allowedTypeIds.length) {
			const types = await tx
				.select({ id: carrierTypes.id })
				.from(carrierTypes)
				.where(
					and(
						eq(carrierTypes.areaId, areaId),
						inArray(carrierTypes.id, change.allowedTypeIds.filter(isUuid))
					)
				);
			if (types.length !== change.allowedTypeIds.length) return { error: 'Unbekannter Typ.' };
		}
		const set: Partial<typeof locations.$inferInsert> = {};
		if (change.slotKind) set.slotKind = change.slotKind;
		if (change.capacityHalves !== undefined) set.capacityHalves = change.capacityHalves;
		if (change.active !== undefined) set.active = change.active;
		if (Object.keys(set).length)
			await tx.update(locations).set(set).where(inArray(locations.id, ids));
		if (change.allowedTypeIds) {
			await tx.delete(slotCarrierTypes).where(inArray(slotCarrierTypes.slotId, ids));
			const rows = ids.flatMap((slotId) =>
				change.allowedTypeIds!.map((carrierTypeId) => ({ areaId, slotId, carrierTypeId }))
			);
			for (let i = 0; i < rows.length; i += 500)
				await tx.insert(slotCarrierTypes).values(rows.slice(i, i + 500));
		}
		return { count: ids.length };
	});
	if ('error' in res) return { ok: false, errors: { auswahl: res.error ?? 'Fehler' } };
	await audit({
		category: 'admin',
		action: 'storage.slots_changed',
		actorId: who.personId,
		areaId,
		entityType: 'location',
		details: { count: res.count, ...change, allowedTypeIds: change.allowedTypeIds?.length ?? null },
		ip: who.ip
	});
	return { ok: true, count: res.count };
}

/** Feld einer Fläche umbenennen; der alte Name bleibt 90 Tage auffindbar. */
export async function renameField(
	who: Who,
	areaId: string,
	slotId: string,
	newLabel: string
): Promise<Result> {
	const label = cleanText(newLabel, 30);
	const key = searchKey(label);
	if (!label || !key)
		return { ok: false, errors: { label: 'Bitte einen Namen mit Buchstaben oder Ziffern.' } };
	if (!isUuid(slotId)) return { ok: false, errors: { label: 'Fach nicht gefunden.' } };
	const res = await scoped(who.personId, async (tx) => {
		const [slot] = await tx
			.select({
				id: locations.id,
				label: locations.label,
				searchKey: locations.searchKey,
				parentKind: parentLoc.kind
			})
			.from(locations)
			.innerJoin(parentLoc, eq(parentLoc.id, locations.parentId))
			.where(
				and(eq(locations.id, slotId), eq(locations.areaId, areaId), eq(locations.kind, 'slot'))
			)
			.for('update', { of: locations });
		if (!slot) return 'Fach nicht gefunden.';
		if (slot.parentKind !== 'surface') return 'Nur Felder einer Fläche lassen sich umbenennen.';
		if (slot.searchKey === key) return 'Der Name ist unverändert.';
		const clash = await existingKeys(tx, areaId, [key], slot.id);
		if (clash.length) return `„${clash[0]}“ gibt es im Bereich schon.`;
		await tx.insert(locationAliases).values({
			areaId,
			locationId: slot.id,
			label: slot.label,
			searchKey: slot.searchKey,
			validUntil: sql`now() + ${`${ALIAS_DAYS} days`}::interval`
		});
		await tx.update(locations).set({ label, searchKey: key }).where(eq(locations.id, slot.id));
		return null;
	}).catch((err) => {
		if (isUniqueViolation(err)) return 'Diesen Namen gibt es im Bereich schon.';
		throw err;
	});
	if (res) return { ok: false, errors: { label: res } };
	await audit({
		category: 'admin',
		action: 'storage.field_renamed',
		actorId: who.personId,
		areaId,
		entityType: 'location',
		entityId: slotId,
		ip: who.ip
	});
	return { ok: true };
}

// ---------------------------------------------------------------------------
// Trägertypen und Träger
// ---------------------------------------------------------------------------

export async function listCarrierTypes(personId: string, areaId: string) {
	return scoped(personId, (tx) =>
		tx
			.select()
			.from(carrierTypes)
			.where(eq(carrierTypes.areaId, areaId))
			.orderBy(desc(carrierTypes.sizeHalves), asc(carrierTypes.name))
	);
}

export async function createCarrierType(
	who: Who,
	areaId: string,
	input: {
		name: string;
		sizeHalves: number;
		outerDims: string;
		innerDims: string;
		maxLoadKg: number | null;
	}
): Promise<Result> {
	const errors: Errors = {};
	const name = cleanText(input.name, 40);
	if (name.length < 2) errors.name = 'Bitte 2 bis 40 Zeichen.';
	if (![1, 2, 3, 4].includes(input.sizeHalves)) errors.sizeHalves = 'Bitte eine Größe wählen.';
	if (
		input.maxLoadKg !== null &&
		(!Number.isInteger(input.maxLoadKg) || input.maxLoadKg < 1 || input.maxLoadKg > 100_000)
	) {
		errors.maxLoadKg = 'Tragfähigkeit in kg, 1 bis 100.000.';
	}
	if (Object.keys(errors).length) return { ok: false, errors };
	const inserted = await scoped(who.personId, (tx) =>
		tx
			.insert(carrierTypes)
			.values({
				areaId,
				name,
				sizeHalves: input.sizeHalves,
				outerDims: cleanText(input.outerDims, 60) || null,
				innerDims: cleanText(input.innerDims, 60) || null,
				maxLoadKg: input.maxLoadKg
			})
			.onConflictDoNothing()
			.returning({ id: carrierTypes.id })
	);
	if (!inserted.length) return { ok: false, errors: { name: 'Diesen Typ gibt es schon.' } };
	await audit({
		category: 'admin',
		action: 'storage.carrier_type_created',
		actorId: who.personId,
		areaId,
		entityType: 'carrier_type',
		entityId: inserted[0].id,
		ip: who.ip
	});
	return { ok: true };
}

export const CARRIER_PREFIX = /^[A-Z]{1,4}-?$/;

/** Träger als Serie anlegen: Vorsilbe + fortlaufende Nummer, z. B. „WG-0101“ bis „WG-0120“. */
/**
 * Sperre für die Vergabe von Vorsilben eines Bereichs: Arten und Trägerserien
 * prüfen und vergeben nacheinander, sonst könnten beide dieselbe Vorsilbe bekommen.
 */
export async function lockPrefixes(tx: ScopedTx, areaId: string): Promise<void> {
	await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`prefix:${areaId}`}, 11))`);
}

export async function createCarrierSeries(
	who: Who,
	areaId: string,
	input: { typeId: string; prefix: string; from: number; to: number; digits: number }
): Promise<Result<{ count: number }>> {
	const errors: Errors = {};
	const prefix = input.prefix.trim().toUpperCase();
	if (!CARRIER_PREFIX.test(prefix))
		errors.prefix = '1 bis 4 Buchstaben, optional mit Bindestrich, z. B. „WG-“.';
	const { from, to, digits } = input;
	if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to > 99_999) {
		errors.range = 'Von und bis: ganze Zahlen, bis ≥ von.';
	} else if (to - from + 1 > 1000)
		errors.range = `Höchstens 1000 ${(await begriffeFuerBereich(areaId)).traeger.mehr} auf einmal.`;
	if (![1, 2, 3, 4, 5].includes(digits)) errors.digits = 'Stellen: 1 bis 5.';
	if (!isUuid(input.typeId)) errors.typeId = 'Bitte einen Typ wählen.';
	if (Object.keys(errors).length) return { ok: false, errors };

	const codes = Array.from(
		{ length: to - from + 1 },
		(_, i) => prefix + String(from + i).padStart(digits, '0')
	);
	const res = await scoped(who.personId, async (tx) => {
		const [type] = await tx
			.select({ id: carrierTypes.id })
			.from(carrierTypes)
			.where(and(eq(carrierTypes.id, input.typeId), eq(carrierTypes.areaId, areaId)));
		if (!type) return { error: { typeId: 'Bitte einen Typ wählen.' } as Errors };
		await lockPrefixes(tx, areaId);
		// Kennungen von Teilen und Trägern dürfen sich beim Scannen nicht überschneiden
		const letters = searchKey(prefix);
		const [usedByItems] = await tx
			.select({ prefix: itemTypes.codePrefix })
			.from(itemTypes)
			.where(and(eq(itemTypes.areaId, areaId), eq(itemTypes.codePrefix, letters)));
		if (usedByItems) {
			return {
				error: { prefix: 'Diese Vorsilbe nutzt schon eine Art in den Einstellungen.' } as Errors
			};
		}
		const keys = codes.map(searchKey);
		const taken = await tx
			.select({ code: carriers.code })
			.from(carriers)
			.where(and(eq(carriers.areaId, areaId), inArray(carriers.searchKey, keys)));
		if (taken.length) {
			return {
				error: {
					range: `Diese Kennungen gibt es schon: ${taken
						.slice(0, 5)
						.map((t) => t.code)
						.join(', ')}`
				}
			};
		}
		await tx
			.insert(carriers)
			.values(
				codes.map((code, i) => ({ areaId, code, searchKey: keys[i], carrierTypeId: type.id }))
			);
		return { count: codes.length };
	}).catch((err) => {
		if (isUniqueViolation(err)) {
			return {
				error: { range: 'Einige Kennungen wurden gerade gleichzeitig angelegt.' } as Errors
			};
		}
		throw err;
	});
	if ('error' in res && res.error) return { ok: false, errors: res.error };
	await audit({
		category: 'admin',
		action: 'storage.carriers_created',
		actorId: who.personId,
		areaId,
		entityType: 'carrier',
		details: { count: res.count, from: codes[0], to: codes.at(-1) },
		ip: who.ip
	});
	return { ok: true, count: res.count };
}

/** Filter der Träger-Liste (Seite und Export, Spec Kap. 6.2) */
export interface CarrierFilter {
	q?: string;
	/** store = im Lager, outside = außerhalb (nicht bereitgemeldet), ready = bereit zum Einlagern */
	where?: 'all' | 'store' | 'outside' | 'ready';
	/** Ort außerhalb (Name aus dem Katalog oder freie Angabe); null = ohne Ort */
	ort?: string | null;
	typeId?: string;
}

/** Filter aus der Adresse (wo, q, typ, ort, ohneort) */
export function carrierFilterFromParams(sp: URLSearchParams): CarrierFilter & { gueltig: boolean } {
	const q = (sp.get('q') ?? '').trim().slice(0, 40);
	const wo = sp.get('wo');
	const ohneOrt = sp.get('ohneort') === '1';
	// wie gespeicherte Orte bereinigt (Steuer-, Format- und Richtungszeichen)
	const ort = ohneOrt ? null : cleanLabel((sp.get('ort') ?? '').slice(0, 200), 80) || undefined;
	const typ = sp.get('typ') ?? '';
	return {
		q: q || undefined,
		where:
			ort !== undefined
				? 'outside'
				: wo === 'lager'
					? 'store'
					: wo === 'aussen'
						? 'outside'
						: wo === 'bereit'
							? 'ready'
							: 'all',
		ort,
		typeId: isUuid(typ) ? typ : undefined,
		gueltig: !q || validLookup(q)
	};
}

/**
 * Suche in der Liste: Anfang der Kennung; nur Ziffern (seit 0.59.1) suchen den Anfang der
 * Nummer hinter der Vorsilbe („41“ findet „KW-0412“). Der Schlüssel enthält nur Buchstaben und
 * Ziffern (searchKey), im Muster also keine Sonderzeichen.
 */
function carrierSuche(key: string) {
	if (!key) return undefined;
	return /^\d+$/.test(key)
		? sql`${carriers.searchKey} ~ ${`^\\D*${key}`}`
		: sql`${carriers.searchKey} like ${`${key}%`}`;
}

/** Bedingung für die Träger eines Bereichs; setzt den Join auf catalog_entry (Ort) voraus. */
export function carrierWhere(areaId: string, f: CarrierFilter) {
	return and(
		eq(carriers.areaId, areaId),
		eq(carriers.active, true),
		f.q ? carrierSuche(searchKey(f.q)) : undefined,
		f.typeId ? eq(carriers.carrierTypeId, f.typeId) : undefined,
		f.where === 'store' ? sql`${carriers.slotId} is not null` : undefined,
		// außerhalb ohne die bereitgemeldeten (die stehen als eigener Zustand)
		f.where === 'outside' ? and(isNull(carriers.slotId), eq(carriers.ready, false)) : undefined,
		f.where === 'ready' ? and(isNull(carriers.slotId), eq(carriers.ready, true)) : undefined,
		f.ort === null
			? sql`nullif(coalesce(${catalogEntries.label}, ${carriers.outsideNote}), '') is null`
			: f.ort
				? sql`coalesce(${catalogEntries.label}, ${carriers.outsideNote}) = ${f.ort}`
				: undefined
	);
}

export async function listCarriers(personId: string, areaId: string, f: CarrierFilter) {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: carriers.id,
				code: carriers.code,
				type: carrierTypes.name,
				slotId: carriers.slotId,
				slot: locations.label,
				outsideNote: sql<string | null>`coalesce(${catalogEntries.label}, ${carriers.outsideNote})`,
				ready: carriers.ready,
				teile: sql<number>`(select count(*)::int from item i where i.carrier_id = carrier.id and i.status <> 'retired')`,
				// offener Transport, in dem der Träger steht (Nummer)
				transport: sql<
					number | null
				>`(select min(t.number) from transport_line l join transport t on t.id = l.transport_id where l.carrier_id = carrier.id and t.status in ('requested', 'confirmed', 'tentative', 'proposed'))`
			})
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.leftJoin(locations, eq(locations.id, carriers.slotId))
			.leftJoin(catalogEntries, eq(catalogEntries.id, carriers.outsidePlaceId))
			.where(carrierWhere(areaId, f))
			.orderBy(asc(carriers.code))
			.limit(500)
	);
}

/** Zahlen je Zustand für die Chips (mit Suche und Typ, ohne Zustand und Ort) */
export async function countCarriers(personId: string, areaId: string, f: CarrierFilter) {
	return scoped(personId, async (tx) => {
		const [r] = await tx
			.select({
				alle: sql<number>`count(*)::int`,
				lager: sql<number>`count(*) filter (where ${carriers.slotId} is not null)::int`,
				aussen: sql<number>`count(*) filter (where ${carriers.slotId} is null and not ${carriers.ready})::int`,
				bereit: sql<number>`count(*) filter (where ${carriers.slotId} is null and ${carriers.ready})::int`
			})
			.from(carriers)
			.leftJoin(catalogEntries, eq(catalogEntries.id, carriers.outsidePlaceId))
			.where(carrierWhere(areaId, { q: f.q, typeId: f.typeId }));
		return r;
	});
}

export async function getCarrier(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const data = await scoped(personId, async (tx) => {
		const [c] = await tx
			.select({
				id: carriers.id,
				code: carriers.code,
				type: carrierTypes.name,
				size: carrierTypes.sizeHalves,
				maxLoadKg: carrierTypes.maxLoadKg,
				innerDims: carrierTypes.innerDims,
				outerDims: carrierTypes.outerDims,
				slotId: carriers.slotId,
				slot: locations.label,
				lagerort: sql<
					string | null
				>`(select p.label from location p where p.id = ${locations.parentId})`,
				outsideNote: sql<string | null>`coalesce(${catalogEntries.label}, ${carriers.outsideNote})`,
				ready: carriers.ready
			})
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.leftJoin(locations, eq(locations.id, carriers.slotId))
			.leftJoin(catalogEntries, eq(catalogEntries.id, carriers.outsidePlaceId))
			.where(and(eq(carriers.id, id), eq(carriers.areaId, areaId)));
		if (!c) return null;
		const moves = await tx
			.select({
				at: carrierMovements.at,
				from: sql<
					string | null
				>`(select label from location l where l.id = ${carrierMovements.fromSlotId})`,
				to: sql<
					string | null
				>`(select label from location l where l.id = ${carrierMovements.toSlotId})`,
				place: sql<
					string | null
				>`(select label from catalog_entry c where c.id = ${carrierMovements.toPlaceId})`,
				toSlotId: carrierMovements.toSlotId,
				note: carrierMovements.note,
				personId: carrierMovements.personId
			})
			.from(carrierMovements)
			.where(eq(carrierMovements.carrierId, id))
			.orderBy(desc(carrierMovements.id))
			.limit(50);
		// Was auf dem Träger liegt (ohne Ausgesonderte), für „Darauf“
		const darauf = await tx
			.select({
				id: items.id,
				code: items.code,
				title: items.title,
				status: items.status,
				condition: items.condition
			})
			.from(items)
			.where(
				and(eq(items.areaId, areaId), eq(items.carrierId, id), sql`${items.status} <> 'retired'`)
			)
			.orderBy(asc(items.code))
			.limit(201);
		return { carrier: c, moves, darauf };
	});
	if (!data) return null;
	return { ...data, moves: await withNames(data.moves) };
}

// ---------------------------------------------------------------------------
// Suchen, ein- und auslagern
// ---------------------------------------------------------------------------

export interface LookupHit {
	kind: 'slot' | 'carrier';
	id: string;
	label: string;
	info: string;
}

/** Platz oder Träger zu einer Eingabe (Tippen oder Scan), unabhängig von der Schreibweise. */
export async function lookup(
	personId: string,
	areaId: string,
	input: string
): Promise<LookupHit[]> {
	const key = searchKey(input);
	if (!key) return [];
	return scoped(personId, async (tx) => {
		const slots = await tx
			.select({
				id: locations.id,
				label: locations.label,
				parent: parentLoc.label
			})
			.from(locations)
			.innerJoin(parentLoc, eq(parentLoc.id, locations.parentId))
			.where(
				and(eq(locations.areaId, areaId), eq(locations.kind, 'slot'), eq(locations.searchKey, key))
			)
			.limit(20);
		const aliases = await tx
			.select({ id: locations.id, label: locations.label, old: locationAliases.label })
			.from(locationAliases)
			.innerJoin(locations, eq(locations.id, locationAliases.locationId))
			.where(
				and(
					eq(locationAliases.areaId, areaId),
					eq(locationAliases.searchKey, key),
					gt(locationAliases.validUntil, sql`now()`)
				)
			)
			.limit(20);
		const cs = await tx
			.select({ id: carriers.id, code: carriers.code, type: carrierTypes.name })
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(
				and(
					eq(carriers.areaId, areaId),
					// nur die Nummer („412“ oder „0412“) findet auch „KW-0412“ (seit 0.59.1)
					/^\d+$/.test(key)
						? sql`${carriers.searchKey} ~ ${`^\\D*${key}$`}`
						: eq(carriers.searchKey, key)
				)
			)
			.orderBy(carriers.searchKey)
			.limit(20);
		return [
			...slots.map((s) => ({
				kind: 'slot' as const,
				id: s.id,
				label: s.label,
				info: `Fach in ${s.parent}`
			})),
			...aliases
				.filter((a) => !slots.some((s) => s.id === a.id))
				.map((a) => ({
					kind: 'slot' as const,
					id: a.id,
					label: a.label,
					info: `hieß früher „${a.old}“`
				})),
			...cs.map((c) => ({ kind: 'carrier' as const, id: c.id, label: c.code, info: c.type }))
		];
	});
}

export type StoreResult =
	| { ok: true; label: string }
	| { ok: false; reason: 'confirm'; message: string }
	| { ok: false; reason: 'error'; message: string };

/**
 * Träger in ein Fach stellen. Nicht zulässiger Typ, Fach ohne Träger oder
 * gesperrt: abgelehnt. Fach voll: nur nach Rückfrage (dann überbelegt).
 * Das Fach wird gesperrt (lockSlots), damit zwei gleichzeitige Buchungen
 * die Fassung nicht gemeinsam überschreiten.
 */
export async function storeCarrier(
	who: Who,
	areaId: string,
	input: { carrierId?: string; carrierCode?: string; slotId: string; confirm: boolean }
): Promise<StoreResult> {
	if (!isUuid(input.slotId)) return { ok: false, reason: 'error', message: 'Fach nicht gefunden.' };
	const res = await scoped(
		who.personId,
		async (tx): Promise<StoreResult & { carrierId?: string; from?: string | null }> => {
			// Sperre je Fach (die App-Rolle darf Fächer nicht ändern, also kein FOR UPDATE)
			await lockSlots(tx, [input.slotId]);
			const [slot] = await tx
				.select()
				.from(locations)
				.where(
					and(
						eq(locations.id, input.slotId),
						eq(locations.areaId, areaId),
						eq(locations.kind, 'slot')
					)
				);
			if (!slot) return { ok: false, reason: 'error', message: 'Fach nicht gefunden.' };
			const carrierWhere =
				input.carrierId && isUuid(input.carrierId)
					? eq(carriers.id, input.carrierId)
					: eq(carriers.searchKey, searchKey(input.carrierCode ?? ''));
			const [c] = await tx
				.select({
					id: carriers.id,
					code: carriers.code,
					slotId: carriers.slotId,
					typeId: carriers.carrierTypeId,
					size: carrierTypes.sizeHalves,
					type: carrierTypes.name
				})
				.from(carriers)
				.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
				.where(and(eq(carriers.areaId, areaId), eq(carriers.active, true), carrierWhere))
				.for('update', { of: carriers });
			if (!c)
				return {
					ok: false,
					reason: 'error',
					message: `${gross(kein((await begriffeFuerBereich(areaId)).traeger))} mit dieser Kennung im Bereich.`
				};
			if (c.slotId === slot.id)
				return { ok: false, reason: 'error', message: `${c.code} steht schon in ${slot.label}.` };
			if (!slot.active || slot.slotKind === 'locked')
				return { ok: false, reason: 'error', message: `${slot.label} ist gesperrt.` };
			if (!acceptsCarriers(slot.slotKind as SlotKind)) {
				return {
					ok: false,
					reason: 'error',
					message: `${slot.label} ist nicht für ${(await begriffeFuerBereich(areaId)).traeger.mehr} vorgesehen.`
				};
			}
			const allowed = await tx
				.select({ id: slotCarrierTypes.carrierTypeId })
				.from(slotCarrierTypes)
				.where(eq(slotCarrierTypes.slotId, slot.id));
			if (allowed.length && !allowed.some((a) => a.id === c.typeId)) {
				return {
					ok: false,
					reason: 'error',
					message: `${c.type} passt nicht in ${slot.label} (nicht zulässig).`
				};
			}
			const [{ used }] = await tx
				.select({ used: sql<number>`coalesce(sum(${carrierTypes.sizeHalves}), 0)::int` })
				.from(carriers)
				.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
				.where(and(eq(carriers.slotId, slot.id), eq(carriers.active, true)));
			if (used + c.size > (slot.capacityHalves ?? 0) && !input.confirm) {
				return {
					ok: false,
					reason: 'confirm',
					message: `${slot.label} ist danach überbelegt. Trotzdem einlagern?`
				};
			}
			await tx
				.update(carriers)
				.set({ slotId: slot.id, outsideNote: null, outsidePlaceId: null, ready: false })
				.where(eq(carriers.id, c.id));
			await tx.insert(carrierMovements).values({
				areaId,
				carrierId: c.id,
				fromSlotId: c.slotId,
				toSlotId: slot.id,
				note: used + c.size > (slot.capacityHalves ?? 0) ? 'überbelegt nach Rückfrage' : null,
				personId: who.personId
			});
			return { ok: true, label: `${c.code} → ${slot.label}`, carrierId: c.id, from: c.slotId };
		}
	);
	if (res.ok) {
		await audit({
			category: 'admin',
			action: 'storage.carrier_stored',
			actorId: who.personId,
			areaId,
			entityType: 'carrier',
			entityId: res.carrierId,
			ip: who.ip
		});
	}
	const { ok, ...rest } = res;
	return ok ? { ok: true, label: (rest as { label: string }).label } : (res as StoreResult);
}

/** Träger aus dem Fach holen; er steht dann außerhalb (Ort aus dem Katalog, optional). */
export async function removeCarrier(
	who: Who,
	areaId: string,
	carrierId: string,
	placeId: string | null
): Promise<Result> {
	if (!isUuid(carrierId))
		return {
			ok: false,
			errors: { carrier: `${(await begriffeFuerBereich(areaId)).traeger.ein} nicht gefunden.` }
		};
	if (placeId !== null && !isUuid(placeId))
		return { ok: false, errors: { place: 'Unbekannter Ort.' } };
	const res = await scoped(who.personId, async (tx) => {
		if (placeId) {
			const [place] = await tx
				.select({ id: catalogEntries.id })
				.from(catalogEntries)
				.where(
					and(
						eq(catalogEntries.id, placeId),
						eq(catalogEntries.areaId, areaId),
						eq(catalogEntries.catalog, 'place'),
						eq(catalogEntries.active, true)
					)
				);
			if (!place) return 'Unbekannter Ort.';
		}
		const [c] = await tx
			.select({ id: carriers.id, slotId: carriers.slotId })
			.from(carriers)
			.where(
				and(eq(carriers.id, carrierId), eq(carriers.areaId, areaId), eq(carriers.active, true))
			)
			.for('update');
		if (!c) return `${(await begriffeFuerBereich(areaId)).traeger.ein} nicht gefunden.`;
		if (!c.slotId)
			return `${gross(der((await begriffeFuerBereich(areaId)).traeger))} steht nicht im Lager.`;
		await tx
			.update(carriers)
			.set({ slotId: null, outsidePlaceId: placeId, outsideNote: null })
			.where(eq(carriers.id, c.id));
		await tx.insert(carrierMovements).values({
			areaId,
			carrierId: c.id,
			fromSlotId: c.slotId,
			toSlotId: null,
			toPlaceId: placeId,
			personId: who.personId
		});
		return null;
	});
	if (res) return { ok: false, errors: { carrier: res } };
	await audit({
		category: 'admin',
		action: 'storage.carrier_removed',
		actorId: who.personId,
		areaId,
		entityType: 'carrier',
		entityId: carrierId,
		details: { placeId },
		ip: who.ip
	});
	return { ok: true };
}

/** „Bereit zum Einlagern“ setzen oder zurücknehmen (nur für Träger außerhalb). */
export async function setReady(
	who: Who,
	areaId: string,
	carrierId: string,
	ready: boolean
): Promise<boolean> {
	if (!isUuid(carrierId)) return false;
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(carriers)
			.set({ ready })
			.where(and(eq(carriers.id, carrierId), eq(carriers.areaId, areaId), isNull(carriers.slotId)))
			.returning({ id: carriers.id })
	);
	if (rows.length !== 1) return false;
	await audit({
		category: 'admin',
		action: ready ? 'storage.carrier_ready' : 'storage.carrier_not_ready',
		actorId: who.personId,
		areaId,
		entityType: 'carrier',
		entityId: carrierId,
		ip: who.ip
	});
	return true;
}
