/**
 * Bereichseinstellungen (Spec Kap. 8): Arten mit Größenart und Kennungsaufbau,
 * Merkmale, Kataloge (Schlagworte, Prüfstatus, Orte außerhalb). Pflege durch die
 * Bereichsverwaltung; alles über scoped() (RLS). Nichts wird gelöscht, nur
 * ausgeblendet, damit Verlauf und spätere Teile lesbar bleiben.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import {
	ATTRIBUTE_TYPES,
	CATALOGS,
	CODE_PREFIX,
	parseChoices,
	SIZE_KINDS,
	type AttributeType,
	type Catalog,
	type SizeKind
} from '../bereich.ts';
import { cleanLabel } from '../lager.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { scoped } from './db/index.ts';
import { attributeDefs, carriers, catalogEntries, itemTypes } from './db/schema.ts';
import { isUuid, lockPrefixes, type Errors, type Result, type Who } from './lager.ts';
import type { ScopedTx } from './db/index.ts';

/** Höchstmengen je Bereich (Spec Kap. 8). */
export const MAX_ENTRIES_PER_CATALOG = 500;
export const MAX_ATTRIBUTES = 100;
export const MAX_ITEM_TYPES = 100;

async function countRows(
	tx: ScopedTx,
	table: typeof itemTypes | typeof attributeDefs,
	areaId: string
) {
	const [{ n }] = await tx
		.select({ n: sql<number>`count(*)::int` })
		.from(table)
		.where(eq(table.areaId, areaId));
	return n;
}

export function isUniqueViolation(err: unknown): boolean {
	const e = err as { code?: string; cause?: { code?: string } };
	return e?.code === '23505' || e?.cause?.code === '23505';
}

export async function loadSettings(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const types = await tx
			.select()
			.from(itemTypes)
			.where(eq(itemTypes.areaId, areaId))
			.orderBy(asc(itemTypes.name));
		const attrs = await tx
			.select()
			.from(attributeDefs)
			.where(eq(attributeDefs.areaId, areaId))
			.orderBy(asc(attributeDefs.sort), asc(attributeDefs.name));
		const entries = await tx
			.select()
			.from(catalogEntries)
			.where(eq(catalogEntries.areaId, areaId))
			.orderBy(asc(catalogEntries.sort), asc(catalogEntries.label));
		return { types, attrs, entries };
	});
}

/**
 * Verwendung für die Einstellungen (seit 0.55.0): Teile je Art, je Merkmal (Wert gesetzt),
 * je Schlagwort und Prüfstatus, Träger je Ort außerhalb; dazu die Schlagwort-Gruppen.
 * Ausgesonderte Teile zählen nicht. Nur Zahlen, über scoped() (RLS).
 */
export async function loadUsage(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const zahlen = async (q: ReturnType<typeof sql>) =>
			new Map(
				(await tx.execute<{ id: string; n: number }>(q)).map((r) => [r.id, Number(r.n)] as const)
			);
		const types = await zahlen(
			sql`select item_type_id as id, count(*)::int as n from item where area_id = ${areaId} and status <> 'retired' group by item_type_id`
		);
		const attrs = await zahlen(
			sql`select k as id, count(*)::int as n from item, jsonb_object_keys(item.attributes) as k where area_id = ${areaId} and status <> 'retired' group by k`
		);
		const tags = await zahlen(
			sql`select t as id, count(*)::int as n from item, unnest(item.tag_ids) as t where area_id = ${areaId} and status <> 'retired' group by t`
		);
		const checks = await zahlen(
			sql`select check_id as id, count(*)::int as n from item where area_id = ${areaId} and status <> 'retired' and check_id is not null group by check_id`
		);
		const places = await zahlen(
			sql`select outside_place_id as id, count(*)::int as n from carrier where area_id = ${areaId} and outside_place_id is not null group by outside_place_id`
		);
		const groups = (
			await tx.execute<{ id: string; name: string }>(
				sql`select id, name from tag_group where area_id = ${areaId} order by sort, name`
			)
		).map((g) => ({ id: g.id, name: g.name }));
		return { types, attrs, entries: new Map([...tags, ...checks, ...places]), groups };
	});
}

/** Aktive Orte außerhalb (Auswahl beim Auslagern). */
export async function listPlaces(personId: string, areaId: string) {
	return scoped(personId, (tx) =>
		tx
			.select({ id: catalogEntries.id, label: catalogEntries.label })
			.from(catalogEntries)
			.where(
				and(
					eq(catalogEntries.areaId, areaId),
					eq(catalogEntries.catalog, 'place'),
					eq(catalogEntries.active, true)
				)
			)
			.orderBy(asc(catalogEntries.sort), asc(catalogEntries.label))
	);
}

// ---------------------------------------------------------------------------
// Arten
// ---------------------------------------------------------------------------

export interface ItemTypeInput {
	name: string;
	sizeKind: string;
	prefix: string;
	separator: string;
	digits: number;
}

export async function createItemType(
	who: Who,
	areaId: string,
	input: ItemTypeInput
): Promise<Result> {
	const errors: Errors = {};
	const name = cleanLabel(input.name, 40);
	const prefix = input.prefix.trim().toUpperCase();
	if (name.length < 2) errors.name = 'Bitte 2 bis 40 Zeichen.';
	if (!SIZE_KINDS.includes(input.sizeKind as SizeKind))
		errors.sizeKind = 'Bitte eine Größenart wählen.';
	if (!CODE_PREFIX.test(prefix)) errors.prefix = '1 bis 4 Großbuchstaben, z. B. „PD“.';
	if (input.separator !== '' && input.separator !== '-')
		errors.separator = 'Bindestrich oder keins.';
	if (!Number.isInteger(input.digits) || input.digits < 3 || input.digits > 6) {
		errors.digits = 'Stellen: 3 bis 6.';
	}
	if (Object.keys(errors).length) return { ok: false, errors };

	const res = await scoped(who.personId, async (tx) => {
		await lockPrefixes(tx, areaId);
		if ((await countRows(tx, itemTypes, areaId)) >= MAX_ITEM_TYPES) {
			return { errors: { name: `Höchstens ${MAX_ITEM_TYPES} Arten je Bereich.` } as Errors };
		}
		// Teile- und Trägerkennungen dürfen sich beim Scannen nicht überschneiden
		const [clash] = await tx
			.select({ code: carriers.code })
			.from(carriers)
			.where(and(eq(carriers.areaId, areaId), sql`${carriers.searchKey} ~ ${`^${prefix}[0-9]+$`}`))
			.limit(1);
		if (clash)
			return {
				errors: {
					prefix: `Die Vorsilbe nutzen schon ${(await begriffeFuerBereich(areaId)).traeger.mehr} (z. B. ${clash.code}).`
				}
			};
		const [row] = await tx
			.insert(itemTypes)
			.values({
				areaId,
				name,
				sizeKind: input.sizeKind as SizeKind,
				codePrefix: prefix,
				codeSeparator: input.separator,
				codeDigits: input.digits
			})
			.returning({ id: itemTypes.id });
		return { id: row.id };
	}).catch((err) => {
		if (isUniqueViolation(err)) {
			return { errors: { name: 'Name oder Vorsilbe gibt es in diesem Bereich schon.' } as Errors };
		}
		throw err;
	});
	if ('errors' in res && res.errors) return { ok: false, errors: res.errors as Errors };
	await audit({
		category: 'admin',
		action: 'settings.item_type_created',
		actorId: who.personId,
		areaId,
		entityType: 'item_type',
		entityId: (res as { id: string }).id,
		details: { name, prefix },
		ip: who.ip
	});
	return { ok: true };
}

/** Name, Größenart und Sichtbarkeit ändern. Vorsilbe bleibt (Kennungen sind vergeben). */
export async function updateItemType(
	who: Who,
	areaId: string,
	id: string,
	input: { name: string; sizeKind: string; active: boolean }
): Promise<Result> {
	const name = cleanLabel(input.name, 40);
	if (!isUuid(id)) return { ok: false, errors: { name: 'Art nicht gefunden.' } };
	if (name.length < 2) return { ok: false, errors: { name: 'Bitte 2 bis 40 Zeichen.' } };
	if (!SIZE_KINDS.includes(input.sizeKind as SizeKind)) {
		return { ok: false, errors: { sizeKind: 'Bitte eine Größenart wählen.' } };
	}
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(itemTypes)
			.set({ name, sizeKind: input.sizeKind as SizeKind, active: input.active })
			.where(and(eq(itemTypes.id, id), eq(itemTypes.areaId, areaId)))
			.returning({ id: itemTypes.id })
	).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (rows === 'dup') return { ok: false, errors: { name: 'Diesen Namen gibt es schon.' } };
	if (!rows.length) return { ok: false, errors: { name: 'Art nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.item_type_changed',
		actorId: who.personId,
		areaId,
		entityType: 'item_type',
		entityId: id,
		details: { name, sizeKind: input.sizeKind, active: input.active },
		ip: who.ip
	});
	return { ok: true };
}

// ---------------------------------------------------------------------------
// Merkmale
// ---------------------------------------------------------------------------

export async function createAttribute(
	who: Who,
	areaId: string,
	input: { name: string; type: string; choices: string; required: boolean }
): Promise<Result> {
	const errors: Errors = {};
	const name = cleanLabel(input.name, 40);
	if (name.length < 2) errors.name = 'Bitte 2 bis 40 Zeichen.';
	if (!ATTRIBUTE_TYPES.includes(input.type as AttributeType))
		errors.type = 'Bitte einen Typ wählen.';
	const type = input.type as AttributeType;
	const withChoices = type === 'select' || type === 'color';
	const parsed = parseChoices(input.choices, type === 'color');
	if (withChoices && !parsed.choices.length)
		errors.choices = 'Bitte mindestens einen Wert, einen je Zeile.';
	if (withChoices && parsed.problems.length) errors.choices = parsed.problems.join(' ');
	if (Object.keys(errors).length) return { ok: false, errors };
	const res = await scoped(who.personId, async (tx) => {
		if ((await countRows(tx, attributeDefs, areaId)) >= MAX_ATTRIBUTES) return 'max' as const;
		return tx
			.insert(attributeDefs)
			.values({
				areaId,
				name,
				type,
				// new attributes go to the end of the list
				sort: sql`(select coalesce(max(a.sort), 0) + 1 from attribute_def a where a.area_id = ${areaId})`,
				choices: withChoices ? parsed.choices : [],
				required: input.required
			})
			.returning({ id: attributeDefs.id });
	}).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (res === 'dup') return { ok: false, errors: { name: 'Dieses Merkmal gibt es schon.' } };
	if (res === 'max') {
		return { ok: false, errors: { name: `Höchstens ${MAX_ATTRIBUTES} Merkmale je Bereich.` } };
	}
	await audit({
		category: 'admin',
		action: 'settings.attribute_created',
		actorId: who.personId,
		areaId,
		entityType: 'attribute_def',
		entityId: res[0].id,
		details: { name, type },
		ip: who.ip
	});
	return { ok: true };
}

/** Reihenfolge der Merkmale beim Erfassen und auf der Detailseite ändern (seit 0.68.0) */
export async function moveAttribute(
	who: Who,
	areaId: string,
	id: string,
	richtung: 'hoch' | 'runter'
): Promise<Result> {
	const nichtDa = { ok: false, errors: { form: 'Merkmal nicht gefunden.' } } as const;
	if (!isUuid(id)) return nichtDa;
	const moved = await scoped(who.personId, async (tx) => {
		// two moves at the same time: lock in a fixed order, then read the current order
		await tx.execute(
			sql`select id from attribute_def where area_id = ${areaId} order by id for update`
		);
		const rows = await tx
			.select({ id: attributeDefs.id, sort: attributeDefs.sort })
			.from(attributeDefs)
			.where(eq(attributeDefs.areaId, areaId))
			.orderBy(asc(attributeDefs.sort), asc(attributeDefs.name));
		const i = rows.findIndex((a) => a.id === id);
		if (i < 0) return null;
		const j = richtung === 'hoch' ? i - 1 : i + 1;
		if (j < 0 || j >= rows.length) return false;
		[rows[i], rows[j]] = [rows[j], rows[i]];
		let changed = 0;
		for (const [k, a] of rows.entries())
			if (a.sort !== k + 1) {
				const r = await tx
					.update(attributeDefs)
					.set({ sort: k + 1 })
					.where(and(eq(attributeDefs.id, a.id), eq(attributeDefs.areaId, areaId)))
					.returning({ id: attributeDefs.id });
				changed += r.length;
			}
		// RLS leaves the rows of people without the right untouched
		return changed > 0 ? true : null;
	});
	if (moved === null) return nichtDa;
	// already first or last: nothing changed, nothing to log
	if (!moved) return { ok: true };
	await audit({
		category: 'admin',
		action: 'settings.attribute_moved',
		actorId: who.personId,
		areaId,
		entityType: 'attribute_def',
		entityId: id,
		details: { direction: richtung },
		ip: who.ip
	});
	return { ok: true };
}

/** Name, Werte, Pflicht und Sichtbarkeit ändern; der Typ bleibt. */
export async function updateAttribute(
	who: Who,
	areaId: string,
	id: string,
	input: { name: string; choices: string; required: boolean; active: boolean }
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { name: 'Merkmal nicht gefunden.' } };
	const name = cleanLabel(input.name, 40);
	if (name.length < 2) return { ok: false, errors: { name: 'Bitte 2 bis 40 Zeichen.' } };
	const res = await scoped(who.personId, async (tx) => {
		const [def] = await tx
			.select({ type: attributeDefs.type })
			.from(attributeDefs)
			.where(and(eq(attributeDefs.id, id), eq(attributeDefs.areaId, areaId)));
		if (!def) return { errors: { name: 'Merkmal nicht gefunden.' } as Errors };
		const withChoices = def.type === 'select' || def.type === 'color';
		const parsed = parseChoices(input.choices, def.type === 'color');
		if (withChoices && (!parsed.choices.length || parsed.problems.length)) {
			return {
				errors: { choices: parsed.problems.join(' ') || 'Bitte mindestens einen Wert.' } as Errors
			};
		}
		await tx
			.update(attributeDefs)
			.set({
				name,
				choices: withChoices ? parsed.choices : [],
				required: input.required,
				active: input.active
			})
			.where(and(eq(attributeDefs.id, id), eq(attributeDefs.areaId, areaId)));
		return {};
	}).catch((err) => {
		if (isUniqueViolation(err))
			return { errors: { name: 'Diesen Namen gibt es schon.' } as Errors };
		throw err;
	});
	if ('errors' in res && res.errors) return { ok: false, errors: res.errors };
	await audit({
		category: 'admin',
		action: 'settings.attribute_changed',
		actorId: who.personId,
		areaId,
		entityType: 'attribute_def',
		entityId: id,
		details: { name, required: input.required, active: input.active },
		ip: who.ip
	});
	return { ok: true };
}

// ---------------------------------------------------------------------------
// Kataloge
// ---------------------------------------------------------------------------

/** Mehrere Einträge auf einmal (einer je Zeile); vorhandene werden übersprungen. */
export async function addCatalogEntries(
	who: Who,
	areaId: string,
	catalog: string,
	text: string
): Promise<Result<{ added: number; skipped: number }>> {
	if (!CATALOGS.includes(catalog as Catalog))
		return { ok: false, errors: { catalog: 'Unbekannter Katalog.' } };
	const labels = [
		...new Set(
			text
				.split(/\r?\n/)
				.map((l) => cleanLabel(l, 40))
				.filter(Boolean)
		)
	];
	if (!labels.length)
		return { ok: false, errors: { labels: 'Bitte mindestens einen Eintrag, einen je Zeile.' } };
	if (labels.length > 100)
		return { ok: false, errors: { labels: 'Höchstens 100 Einträge auf einmal.' } };
	const added = await scoped(who.personId, async (tx) => {
		const [{ max, count }] = await tx
			.select({
				max: sql<number>`coalesce(max(${catalogEntries.sort}), 0)::int`,
				count: sql<number>`count(*)::int`
			})
			.from(catalogEntries)
			.where(
				and(eq(catalogEntries.areaId, areaId), eq(catalogEntries.catalog, catalog as Catalog))
			);
		if (count + labels.length > MAX_ENTRIES_PER_CATALOG) return null;
		const rows = await tx
			.insert(catalogEntries)
			.values(
				labels.map((label, i) => ({
					areaId,
					catalog: catalog as Catalog,
					label,
					sort: max + i + 1
				}))
			)
			.onConflictDoNothing()
			.returning({ id: catalogEntries.id });
		return rows.length;
	});
	if (added === null) {
		return {
			ok: false,
			errors: { labels: `Höchstens ${MAX_ENTRIES_PER_CATALOG} Einträge je Katalog.` }
		};
	}
	if (added === 0) return { ok: true, added, skipped: labels.length };
	await audit({
		category: 'admin',
		action: 'settings.catalog_added',
		actorId: who.personId,
		areaId,
		entityType: 'catalog_entry',
		details: { catalog, added },
		ip: who.ip
	});
	return { ok: true, added, skipped: labels.length - added };
}

export async function updateCatalogEntry(
	who: Who,
	areaId: string,
	id: string,
	input: { label: string; active: boolean },
	/** Nur Einträge dieses Katalogs (seit 0.55.0 hat jede Seite ihren Katalog) */
	catalog?: Catalog
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { label: 'Eintrag nicht gefunden.' } };
	const label = cleanLabel(input.label, 40);
	if (!label) return { ok: false, errors: { label: 'Bitte einen Namen.' } };
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(catalogEntries)
			.set({ label, active: input.active })
			.where(
				and(
					eq(catalogEntries.id, id),
					eq(catalogEntries.areaId, areaId),
					catalog ? eq(catalogEntries.catalog, catalog) : undefined
				)
			)
			.returning({ id: catalogEntries.id })
	).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (rows === 'dup') return { ok: false, errors: { label: 'Diesen Eintrag gibt es schon.' } };
	if (!rows.length) return { ok: false, errors: { label: 'Eintrag nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.catalog_changed',
		actorId: who.personId,
		areaId,
		entityType: 'catalog_entry',
		entityId: id,
		details: { label, active: input.active },
		ip: who.ip
	});
	return { ok: true };
}
