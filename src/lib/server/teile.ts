/**
 * Teile (Spec Kap. 6.1): erfassen, ändern, umlagern, Status, Verlauf, Fotos.
 * Alles über scoped() (RLS). Lesen jede Rolle im Bereich; erfassen und ändern
 * Bearbeiten und Bereichsverwaltung.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, asc, count, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { featuresOf, itemCode, type SizeKind } from '../bereich.ts';
import { cleanLabel, searchKey, validLookup } from '../lager.ts';
import {
	checkAttributes,
	checkSize,
	CONDITIONS,
	ITEM_STATUSES,
	MAX_PHOTOS,
	MAX_UPLOAD_BYTES,
	PAGE_SIZE,
	parseCountry,
	parseEuro,
	parseKg,
	sniffImage,
	type AttributeDef,
	type AttributeValue,
	type Condition,
	type ItemStatus
} from '../teile.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { AttemptLimiter } from './rate-limit.ts';
import { scoped, type ScopedTx } from './db/index.ts';
import {
	areas,
	attributeDefs,
	carriers,
	carrierTypes,
	catalogEntries,
	files,
	itemEvents,
	itemPhotos,
	items,
	itemTypes,
	locations,
	tagGroups
} from './db/schema.ts';
import { groupNumber, groupOfItem } from './zusammenstellungen.ts';
import { ProjectError, projectsOfItem, setItemProjects } from './projektzuordnung.ts';
import { isUuid, withNames, type Errors, type Result, type Who } from './lager.ts';

/** Ablage der Dateien (Volume, Spec Kap. 9). */
export function filesDir(): string {
	return process.env.FILES_DIR ?? join(process.cwd(), 'data', 'files');
}

export async function formContext(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const types = await tx
			.select({
				id: itemTypes.id,
				name: itemTypes.name,
				sizeKind: itemTypes.sizeKind,
				prefix: itemTypes.codePrefix,
				separator: itemTypes.codeSeparator,
				digits: itemTypes.codeDigits,
				next: itemTypes.nextNumber
			})
			.from(itemTypes)
			.where(and(eq(itemTypes.areaId, areaId), eq(itemTypes.active, true)))
			.orderBy(asc(itemTypes.name));
		const attrs = (await tx
			.select({
				id: attributeDefs.id,
				name: attributeDefs.name,
				type: attributeDefs.type,
				choices: attributeDefs.choices,
				required: attributeDefs.required,
				active: attributeDefs.active
			})
			.from(attributeDefs)
			.where(eq(attributeDefs.areaId, areaId))
			.orderBy(asc(attributeDefs.sort), asc(attributeDefs.name))) as AttributeDef[];
		const entries = await tx
			.select({
				id: catalogEntries.id,
				catalog: catalogEntries.catalog,
				label: catalogEntries.label,
				groupId: catalogEntries.groupId,
				proposed: catalogEntries.proposed
			})
			.from(catalogEntries)
			.where(and(eq(catalogEntries.areaId, areaId), eq(catalogEntries.active, true)))
			.orderBy(asc(catalogEntries.sort), asc(catalogEntries.label));
		const groups = await tx
			.select({ id: tagGroups.id, name: tagGroups.name })
			.from(tagGroups)
			.where(eq(tagGroups.areaId, areaId))
			.orderBy(asc(tagGroups.sort), asc(tagGroups.name));
		const gruppe = new Map(groups.map((g) => [g.id, g.name]));
		// Verwendung je Schlagwort (ohne ausgesonderte) für Vorschläge und „Häufig“
		const uses = new Map(
			(
				await tx.execute<{ id: string; n: number }>(
					sql`select t.id, count(*)::int as n from item i, unnest(i.tag_ids) as t(id)
						where i.area_id = ${areaId} and i.status <> 'retired' group by t.id`
				)
			).map((r) => [r.id, r.n])
		);
		return {
			types,
			attrs,
			groups,
			tags: entries
				.filter((e) => e.catalog === 'tag')
				.map((e) => ({
					id: e.id,
					label: e.label,
					uses: uses.get(e.id) ?? 0,
					groupId: e.groupId,
					...(e.groupId && gruppe.has(e.groupId) ? { gruppe: gruppe.get(e.groupId) } : {}),
					...(e.proposed ? { vorgeschlagen: true } : {})
				})),
			checks: entries.filter((e) => e.catalog === 'check')
		};
	});
}

export interface ItemInput {
	title: string;
	size: string;
	condition: string;
	status: string;
	value: string;
	origin: string;
	weight: string;
	tagIds: string[];
	/** Projekte (seit 0.69.0); ohne Angabe bleibt die Zuordnung, wie sie ist */
	projectIds?: string[];
	checkId: string;
	/** Träger oder Fach (Kennung bzw. Bezeichnung, wie getippt oder gescannt) */
	place: string;
	note: string;
	/** Merkmal-Wert aus dem Formular */
	attr: (id: string) => string;
}

interface Checked {
	title: string;
	size: string | null;
	condition: Condition;
	status: ItemStatus;
	valueCents: number | null;
	originCountry: string | null;
	weightGrams: number | null;
	tagIds: string[];
	checkId: string | null;
	note: string | null;
	attributes: Record<string, AttributeValue>;
}

function checkInput(
	input: ItemInput,
	sizeKind: SizeKind,
	attrs: AttributeDef[],
	known: { tags: string[]; checks: string[] }
): { errors: Errors; values?: Checked } {
	const errors: Errors = {};
	const title = cleanLabel(input.title, 121);
	const len = Array.from(title).length;
	if (len < 2 || len > 120) errors.title = 'Bezeichnung: 2 bis 120 Zeichen.';
	const size = checkSize(sizeKind, input.size);
	if (size.error) errors.size = size.error;
	if (!CONDITIONS.includes(input.condition as Condition))
		errors.condition = 'Bitte einen Zustand wählen.';
	if (!ITEM_STATUSES.includes(input.status as ItemStatus))
		errors.status = 'Bitte einen Status wählen.';
	const value = parseEuro(input.value);
	if (value === 'invalid') errors.value = 'Wert in Euro, z. B. 1250 oder 1250,50.';
	const origin = parseCountry(input.origin);
	if (origin === 'invalid') errors.origin = 'Ursprungsland als Ländercode, z. B. DE.';
	const weight = parseKg(input.weight);
	if (weight === 'invalid') errors.weight = 'Gewicht in kg, z. B. 12,5.';
	const tagIds = [...new Set(input.tagIds)].slice(0, 21);
	if (tagIds.length > 20 || tagIds.some((t) => !known.tags.includes(t)))
		errors.tags = 'Unbekannter Tag.';
	const checkId = input.checkId || null;
	if (checkId && !known.checks.includes(checkId)) errors.check = 'Unbekannter Prüfstatus.';
	const a = checkAttributes(attrs, input.attr);
	Object.assign(errors, a.errors);
	if (Object.keys(errors).length) return { errors };
	return {
		errors,
		values: {
			title,
			size: size.size,
			condition: input.condition as Condition,
			status: input.status as ItemStatus,
			valueCents: value as number | null,
			originCountry: origin as string | null,
			weightGrams: weight as number | null,
			tagIds,
			checkId,
			note: cleanLabel(input.note, 500) || null,
			attributes: a.values
		}
	};
}

/** Meldungen mit den Begriffen des Bereichs (nur im Fehlerfall geladen). */
const nichtGefunden = async (areaId: string) =>
	`${(await begriffeFuerBereich(areaId)).teil.ein} nicht gefunden.`;
const fotosJe = async (areaId: string) =>
	`Höchstens ${MAX_PHOTOS} Fotos je ${(await begriffeFuerBereich(areaId)).teil.ein}.`;

/**
 * Ort auflösen: Träger (beliebig) oder Fach für lose Teile; leer = ohne Ort.
 * Ohne Profil „Träger“ nur Fächer (Spec Kap. 6.10).
 */
async function resolvePlace(
	tx: ScopedTx,
	areaId: string,
	raw: string
): Promise<{ carrierId: string | null; slotId: string | null } | string> {
	const v = raw.trim();
	if (!v) return { carrierId: null, slotId: null };
	const [a] = await tx.select({ profiles: areas.profiles }).from(areas).where(eq(areas.id, areaId));
	const mitTraegern = featuresOf(a?.profiles ?? []).carriers;
	// Begriffe nur laden, wenn eine Meldung entsteht
	const B = () => begriffeFuerBereich(areaId);
	if (!validLookup(v))
		return mitTraegern
			? `Ort: bitte Kennung (${(await B()).traeger.ein}) oder Fach angeben.`
			: 'Ort: bitte Fach angeben.';
	const key = searchKey(v);
	const [c] = mitTraegern
		? await tx
				.select({ id: carriers.id })
				.from(carriers)
				.where(
					and(eq(carriers.areaId, areaId), eq(carriers.searchKey, key), eq(carriers.active, true))
				)
		: [];
	const [s] = await tx
		.select({ id: locations.id, kind: locations.slotKind, active: locations.active })
		.from(locations)
		.where(
			and(eq(locations.areaId, areaId), eq(locations.kind, 'slot'), eq(locations.searchKey, key))
		);
	if (c && s)
		return `„${v}“ ist ${(await B()).traeger.ein} und Fach zugleich; bitte genauer angeben.`;
	if (c) return { carrierId: c.id, slotId: null };
	if (s) {
		if (!s.active || !['parts', 'mixed'].includes(s.kind ?? '')) {
			return `Fach „${v}“ nimmt keine losen ${(await B()).teil.mehr} auf.`;
		}
		return { carrierId: null, slotId: s.id };
	}
	return mitTraegern
		? `„${v}“ ist weder ${(await B()).traeger.ein} noch Fach.`
		: `„${v}“ ist kein Fach.`;
}

function isUniqueViolation(err: unknown): boolean {
	const e = err as { code?: string; cause?: { code?: string } };
	return e?.code === '23505' || e?.cause?.code === '23505';
}

const projektFehler = async (areaId: string): Promise<Errors> => ({
	projects: `${(await begriffeFuerBereich(areaId)).projekt.ein}: Die Auswahl ist nicht mehr möglich (beendet, zusammengeführt oder zu viele). Bitte neu wählen.`
});

/** Teil erfassen; Kennung aus der Art oder ein vorhandenes Etikett. */
export async function createItem(
	who: Who,
	areaId: string,
	typeId: string,
	ownCode: string,
	input: ItemInput
): Promise<Result<{ id: string; code: string }>> {
	if (!isUuid(typeId)) return { ok: false, errors: { type: 'Bitte eine Art wählen.' } };
	const own = ownCode.trim();
	if (own && !OWN_CODE.test(own)) {
		return {
			ok: false,
			errors: {
				code: 'Kennung: Buchstaben A–Z, Ziffern, Leerzeichen, Punkt oder Bindestrich, höchstens 20 Zeichen.'
			}
		};
	}
	const ctx = await formContext(who.personId, areaId);
	const type = ctx.types.find((t) => t.id === typeId);
	if (!type) return { ok: false, errors: { type: 'Bitte eine Art wählen.' } };
	// Eigene Kennung im Schema einer Art (z. B. „TL-0900“) würde die fortlaufende Vergabe stören
	if (own && ctx.types.some((t) => new RegExp(`^${t.prefix}[0-9]+$`).test(searchKey(own)))) {
		return {
			ok: false,
			errors: {
				code: 'Diese Kennung sieht aus wie eine fortlaufende Kennung einer Art; bitte leer lassen.'
			}
		};
	}
	const c = checkInput(input, type.sizeKind, ctx.attrs, {
		tags: ctx.tags.map((t) => t.id),
		checks: ctx.checks.map((t) => t.id)
	});
	if (!c.values) return { ok: false, errors: c.errors };
	const v = c.values;
	const res = await scoped(who.personId, async (tx) => {
		const place = await resolvePlace(tx, areaId, input.place);
		if (typeof place === 'string') return { errors: { place } as Errors };
		let code: string;
		if (own) {
			code = cleanLabel(own, 20);
			if (await codeTaken(tx, areaId, searchKey(code))) {
				const B = await begriffeFuerBereich(areaId);
				return {
					errors: {
						code: `Diese Kennung gibt es im Bereich schon (${B.traeger.ein}, Fach oder ${B.teil.ein}).`
					} as Errors
				};
			}
		} else {
			const free = await nextFreeCode(tx, areaId, type);
			if (!free)
				return { errors: { type: 'Für diese Art ist gerade keine Kennung frei.' } as Errors };
			code = free;
		}
		const [row] = await tx
			.insert(items)
			.values({
				areaId,
				itemTypeId: typeId,
				code,
				searchKey: searchKey(code),
				...v,
				...place
			})
			.returning({ id: items.id });
		await tx.insert(itemEvents).values({
			areaId,
			itemId: row.id,
			kind: 'created',
			toCarrierId: place.carrierId,
			toSlotId: place.slotId,
			personId: who.personId
		});
		// zuletzt: scheitert es, wird die ganze Erfassung zurückgenommen
		await setItemProjects(tx, areaId, row.id, input.projectIds ?? []);
		return { id: row.id, code };
	}).catch(async (err) => {
		if (err instanceof ProjectError) return { errors: await projektFehler(areaId) };
		if (isUniqueViolation(err)) {
			return {
				errors: (own
					? { code: 'Diese Kennung gibt es im Bereich schon.' }
					: { type: 'Kennung wurde gerade vergeben; bitte noch einmal erfassen.' }) as Errors
			};
		}
		throw err;
	});
	if ('errors' in res) return { ok: false, errors: res.errors ?? {} };
	await audit({
		category: 'admin',
		action: 'item.created',
		actorId: who.personId,
		areaId,
		entityType: 'item',
		entityId: res.id,
		details: { code: res.code },
		ip: who.ip
	});
	return { ok: true, ...res };
}

/** Teil ändern; Ortswechsel und Status kommen als eigene Einträge in den Verlauf. */
export async function updateItem(
	who: Who,
	areaId: string,
	id: string,
	input: ItemInput
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { title: await nichtGefunden(areaId) } };
	const ctx = await formContext(who.personId, areaId);
	let zuordnung = { added: [] as string[], removed: [] as string[] };
	const res = await scoped(who.personId, async (tx) => {
		const [cur] = await tx
			.select({
				id: items.id,
				typeId: items.itemTypeId,
				status: items.status,
				carrierId: items.carrierId,
				slotId: items.slotId,
				sizeKind: itemTypes.sizeKind
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.where(and(eq(items.id, id), eq(items.areaId, areaId)))
			.for('update', { of: items });
		if (!cur) return { errors: { title: await nichtGefunden(areaId) } as Errors };
		const c = checkInput(input, cur.sizeKind, ctx.attrs, {
			tags: ctx.tags.map((t) => t.id),
			checks: ctx.checks.map((t) => t.id)
		});
		if (!c.values) return { errors: c.errors };
		const place = await resolvePlace(tx, areaId, input.place);
		if (typeof place === 'string') return { errors: { place } as Errors };
		if (input.projectIds) zuordnung = await setItemProjects(tx, areaId, id, input.projectIds);
		await tx
			.update(items)
			.set({ ...c.values, ...place, updatedAt: sql`now()` })
			.where(eq(items.id, id));
		const moved = place.carrierId !== cur.carrierId || place.slotId !== cur.slotId;
		if (moved) {
			await tx.insert(itemEvents).values({
				areaId,
				itemId: id,
				kind: 'moved',
				fromCarrierId: cur.carrierId,
				fromSlotId: cur.slotId,
				toCarrierId: place.carrierId,
				toSlotId: place.slotId,
				personId: who.personId
			});
		}
		if (c.values.status !== cur.status) {
			await tx.insert(itemEvents).values({
				areaId,
				itemId: id,
				kind: 'status',
				details: { from: cur.status, to: c.values.status },
				personId: who.personId
			});
		}
		await tx
			.insert(itemEvents)
			.values({ areaId, itemId: id, kind: 'edited', personId: who.personId });
		return {};
	}).catch(async (err) => {
		if (err instanceof ProjectError) return { errors: await projektFehler(areaId) };
		throw err;
	});
	if ('errors' in res && res.errors) return { ok: false, errors: res.errors };
	await audit({
		category: 'admin',
		action: 'item.changed',
		actorId: who.personId,
		areaId,
		entityType: 'item',
		entityId: id,
		details:
			zuordnung.added.length || zuordnung.removed.length
				? { projectsAdded: zuordnung.added, projectsRemoved: zuordnung.removed }
				: undefined,
		ip: who.ip
	});
	return { ok: true };
}

export interface ItemFilter {
	q?: string;
	typeId?: string;
	status?: string;
	/** Schlagworte: Teile mit allen gewählten (höchstens 5) */
	tagIds?: string[];
	/** nur Teile dieses Projekts (seit 0.69.0) */
	projectId?: string;
	size?: string;
	attr?: { id: string; value: string };
	/** nur Teile, die repariert werden müssen oder defekt sind */
	repair?: boolean;
	/** Profil „Träger“: Suche auch über die Kennung des Trägers (Standard ja) */
	carriers?: boolean;
}

/** Sortierung der Liste (Spec Kap. 6.1): Kennung (Standard), Bezeichnung, zuletzt geändert */
export const ITEM_SORTS = ['kennung', 'name', 'geaendert'] as const;
export type ItemSort = (typeof ITEM_SORTS)[number];
export const sortFromParams = (sp: URLSearchParams): ItemSort =>
	(ITEM_SORTS as readonly string[]).includes(sp.get('sort') ?? '')
		? (sp.get('sort') as ItemSort)
		: 'kennung';

/** Filter der Teile-Liste aus den Suchparametern (Liste und Export). */
export function filterFromParams(sp: URLSearchParams) {
	const text = (k: string, max = 60) => (sp.get(k) ?? '').slice(0, max).trim();
	return {
		q: text('q'),
		typeId: text('art', 40),
		status: text('status', 10),
		tagIds: [...new Set(sp.getAll('tag').map((t) => t.slice(0, 40)))]
			.filter((t) => isUuid(t))
			.slice(0, 5),
		projectId: isUuid(text('projekt', 40)) ? text('projekt', 40) : '',
		size: text('groesse', 10),
		attr:
			text('merkmal', 40) && text('wert')
				? { id: text('merkmal', 40), value: cleanLabel(text('wert'), 60) }
				: undefined,
		repair: sp.get('zustand') === 'reparatur'
	};
}

/** Wörter einer Suche: höchstens so viele werden einzeln gesucht */
const MAX_WORDS = 6;

/**
 * Suche (Spec Kap. 6.1): entweder die ganze Eingabe als Kennung (Teil: Anfang, Träger: genau)
 * oder jedes Wort irgendwo in Bezeichnung, Art, Schlagworten oder Merkmalen (seit 0.68.0).
 * Nur Angaben, die alle Rollen sehen: keine Notiz, kein Ort. Projekte (Titel oder genaues Kürzel,
 * seit 0.69.0) finden Gäste nicht, weil die Datenbank ihnen die Zuordnung nicht zeigt.
 */
function searchWhere(areaId: string, raw: string, carriers: boolean): SQL | undefined {
	const text = cleanLabel(raw, 60);
	if (!text) return undefined;
	const key = searchKey(text);
	// more words than the limit: the rest is searched as one phrase, never ignored
	const all = text.split(' ');
	const words =
		all.length > MAX_WORDS
			? [...all.slice(0, MAX_WORDS - 1), all.slice(MAX_WORDS - 1).join(' ')]
			: all;
	const attrIds = (types: SQL) =>
		sql`array(select d.id::text from attribute_def d where d.area_id = ${areaId} and d.active and ${types})`;
	const word = (w: string) => {
		const like = `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
		// numbers match exactly, otherwise “2” would find every item with a 2 in some measure
		const number = /^-?\d+([.,]\d+)?$/.test(w)
			? sql` or exists (select 1 from jsonb_each_text(${items.attributes}) v
				where v.value = ${w.replace(',', '.')} and v.key = any (${attrIds(sql`d.type in ('number', 'measure')`)}))`
			: sql``;
		// types and tags are looked up once per query, not once per row
		return sql`(h.text ilike ${like}
			or ${items.itemTypeId} in (select t.id from item_type t where t.area_id = ${areaId} and t.name ilike ${like})
			or ${items.tagIds} && array(select c.id from catalog_entry c where c.area_id = ${areaId} and c.catalog = 'tag' and c.active and c.label ilike ${like})
			or ${items.id} in (select ip.item_id from item_project ip join project p on p.id = ip.project_id left join project_label l on l.project_id = p.id
				where ip.area_id = ${areaId} and (p.title ilike ${like} or l.short_code = ${w.toUpperCase()}))${number})`;
	};
	// title and attribute texts are put together once per row, however many words there are
	const haystack = sql`select concat_ws(chr(10), ${items.title}, (select string_agg(v.value, chr(10)) from jsonb_each_text(${items.attributes}) v
		where v.key = any (${attrIds(sql`d.type in ('select', 'color', 'text')`)}))) as text offset 0`;
	return or(
		key ? sql`${items.searchKey} like ${`${key}%`}` : undefined,
		key && carriers
			? sql`exists (select 1 from carrier c where c.id = ${items.carrierId} and c.search_key = ${key})`
			: undefined,
		sql`exists (select 1 from (${haystack}) h where ${and(...words.map(word))})`
	);
}

export function filterWhere(areaId: string, f: ItemFilter): SQL | undefined {
	return and(
		eq(items.areaId, areaId),
		f.q ? searchWhere(areaId, f.q, f.carriers !== false) : undefined,
		f.projectId && isUuid(f.projectId)
			? sql`${items.id} in (select ip.item_id from item_project ip where ip.area_id = ${areaId} and ip.project_id = ${f.projectId})`
			: undefined,
		f.typeId && isUuid(f.typeId) ? eq(items.itemTypeId, f.typeId) : undefined,
		f.status && ITEM_STATUSES.includes(f.status as ItemStatus)
			? eq(items.status, f.status as ItemStatus)
			: f.status === 'all'
				? undefined
				: sql`${items.status} <> 'retired'`,
		f.tagIds?.length
			? sql`${items.tagIds} @> array[${sql.join(
					f.tagIds.filter(isUuid).map((t) => sql`${t}::uuid`),
					sql`, `
				)}]::uuid[]`
			: undefined,
		f.size ? sizeMatch(f.size) : undefined,
		f.attr && isUuid(f.attr.id)
			? sql`${items.attributes} ->> ${f.attr.id} = ${f.attr.value.slice(0, 60)}`
			: undefined,
		f.repair ? inArray(items.condition, ['repair', 'broken']) : undefined
	);
}

/**
 * Zahlen für die Filter-Chips: je Status (ohne den Statusfilter) und „Reparatur nötig“
 * (ohne den Zustandsfilter), jeweils mit allen anderen Filtern.
 */
/** Eine Suche hält höchstens so lange eine Verbindung zur Datenbank (Schutz vor teuren Eingaben) */
const searchTimeout = (tx: ScopedTx) =>
	tx.execute(sql`select set_config('statement_timeout', '8000', true)`);

export async function countItems(personId: string, areaId: string, f: ItemFilter) {
	return scoped(personId, async (tx) => {
		await searchTimeout(tx);
		const rows = await tx
			.select({ status: items.status, n: count() })
			.from(items)
			.where(filterWhere(areaId, { ...f, status: 'all' }))
			.groupBy(items.status);
		const [{ n: reparatur }] = await tx
			.select({ n: count() })
			.from(items)
			.where(filterWhere(areaId, { ...f, repair: true }));
		const je = Object.fromEntries(ITEM_STATUSES.map((s) => [s, 0])) as Record<ItemStatus, number>;
		for (const r of rows) je[r.status as ItemStatus] = r.n;
		return {
			aktiv: je.stock + je.out,
			alle: je.stock + je.out + je.retired,
			...je,
			reparatur
		};
	});
}

/** Größe: Zahlen ± 1 (Kopfumfang, Schuh, Konfektion in Zahlen), sonst genau. */
function sizeMatch(raw: string): SQL | undefined {
	const v = raw.trim().replace(',', '.').slice(0, 10);
	if (!v) return undefined;
	if (/^\d{1,3}(\.\d)?$/.test(v)) {
		const n = Number(v);
		// CASE: die Umwandlung läuft nur für passende Werte (Reihenfolge von AND ist nicht garantiert)
		return sql`(case when ${items.size} ~ '^[0-9]{1,3}(,5)?$' then replace(${items.size}, ',', '.')::numeric end) between ${n - 1} and ${n + 1}`;
	}
	return eq(items.size, v.toUpperCase());
}

export async function listItems(
	personId: string,
	areaId: string,
	f: ItemFilter,
	limit = PAGE_SIZE,
	sort: ItemSort = 'kennung'
) {
	return scoped(personId, async (tx) => {
		await searchTimeout(tx);
		const where = filterWhere(areaId, f);
		const slot = alias(locations, 'slot');
		const carrierSlot = alias(locations, 'carrier_slot');
		const place = alias(catalogEntries, 'place');
		const rows = await tx
			.select({
				id: items.id,
				code: items.code,
				title: items.title,
				type: itemTypes.name,
				size: items.size,
				status: items.status,
				condition: items.condition,
				carrier: carriers.code,
				carrierId: carriers.id,
				carrierSlot: carrierSlot.label,
				carrierSlotId: carrierSlot.id,
				slot: slot.label,
				slotId: slot.id,
				// außerhalb: Ort aus dem Katalog, sonst die Notiz
				/** Kürzel der Projekte (Gäste: null, RLS) */
				projects: sql<
					string | null
				>`(select string_agg(l.short_code, ', ' order by l.short_code) from item_project ip join project_label l on l.project_id = ip.project_id where ip.item_id = ${items.id})`,
				/** Nummer in der Zusammenstellung, z. B. „1/8“ (Gäste: null, RLS) */
				number: groupNumber,
				outside: sql<string | null>`coalesce(${place.label}, ${carriers.outsideNote})`,
				photo: sql<
					string | null
				>`(select p.file_id from item_photo p join file f on f.id = p.file_id and f.status = 'ready' where p.item_id = ${items.id} order by p.sort, p.created_at limit 1)`
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.leftJoin(carriers, eq(carriers.id, items.carrierId))
			.leftJoin(carrierSlot, eq(carrierSlot.id, carriers.slotId))
			.leftJoin(place, eq(place.id, carriers.outsidePlaceId))
			.leftJoin(slot, eq(slot.id, items.slotId))
			.where(where)
			.orderBy(
				...(sort === 'name'
					? [asc(items.title), asc(items.code)]
					: sort === 'geaendert'
						? [desc(items.updatedAt), asc(items.code)]
						: [asc(items.code)])
			)
			.limit(Math.min(Math.max(limit, PAGE_SIZE), 500));
		const [{ total }] = await tx.select({ total: count() }).from(items).where(where);
		return { rows, total };
	});
}

export async function getItem(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const data = await scoped(personId, async (tx) => {
		const slot = alias(locations, 'slot');
		const slotParent = alias(locations, 'slot_parent');
		const carrierSlot = alias(locations, 'carrier_slot');
		const [it] = await tx
			.select({
				item: items,
				type: itemTypes.name,
				sizeKind: itemTypes.sizeKind,
				carrierCode: carriers.code,
				carrierType: carrierTypes.name,
				carrierSlotId: carriers.slotId,
				carrierSlot: carrierSlot.label,
				slotLabel: slot.label,
				slotParent: slotParent.label,
				slotParentId: slotParent.id
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.leftJoin(carriers, eq(carriers.id, items.carrierId))
			.leftJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.leftJoin(carrierSlot, eq(carrierSlot.id, carriers.slotId))
			.leftJoin(slot, eq(slot.id, items.slotId))
			.leftJoin(slotParent, eq(slotParent.id, slot.parentId))
			.where(and(eq(items.id, id), eq(items.areaId, areaId)));
		if (!it) return null;
		const photos = await tx
			.select({ id: files.id, status: files.status, photoId: itemPhotos.id })
			.from(itemPhotos)
			.innerJoin(files, eq(files.id, itemPhotos.fileId))
			.where(eq(itemPhotos.itemId, id))
			.orderBy(asc(itemPhotos.sort), asc(itemPhotos.createdAt));
		const fromC = alias(carriers, 'from_c');
		const toC = alias(carriers, 'to_c');
		const fromS = alias(locations, 'from_s');
		const toS = alias(locations, 'to_s');
		const events = await tx
			.select({
				at: itemEvents.at,
				kind: itemEvents.kind,
				details: itemEvents.details,
				from: sql<string | null>`coalesce(${fromC.code}, ${fromS.label})`,
				to: sql<string | null>`coalesce(${toC.code}, ${toS.label})`,
				personId: itemEvents.personId
			})
			.from(itemEvents)
			.leftJoin(fromC, eq(fromC.id, itemEvents.fromCarrierId))
			.leftJoin(toC, eq(toC.id, itemEvents.toCarrierId))
			.leftJoin(fromS, eq(fromS.id, itemEvents.fromSlotId))
			.leftJoin(toS, eq(toS.id, itemEvents.toSlotId))
			.where(eq(itemEvents.itemId, id))
			.orderBy(desc(itemEvents.id))
			.limit(50);
		return {
			...it,
			photos,
			events,
			projects: await projectsOfItem(tx, id),
			group: await groupOfItem(tx, id)
		};
	});
	if (!data) return null;
	return { ...data, events: await withNames(data.events) };
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------

/**
 * Foto zu einem Teil hochladen: Typ am Inhalt geprüft, Größe begrenzt, Ablage
 * unter einer zufälligen ID (nie unter einem Namen aus der Anfrage). Der Worker
 * kodiert neu, entfernt Metadaten und legt die Datei nach SHA-256 ab.
 */
export async function addPhoto(
	who: Who,
	areaId: string,
	itemId: string,
	bytes: Uint8Array
): Promise<Result> {
	if (!isUuid(itemId)) return { ok: false, errors: { photo: await nichtGefunden(areaId) } };
	if (bytes.byteLength === 0) return { ok: false, errors: { photo: 'Bitte ein Foto wählen.' } };
	if (bytes.byteLength > MAX_UPLOAD_BYTES) {
		return { ok: false, errors: { photo: 'Foto zu groß (höchstens 15 MB).' } };
	}
	const kind = sniffImage(bytes.subarray(0, 16));
	if (!kind) {
		return {
			ok: false,
			errors: { photo: 'Nur Fotos als JPEG, PNG oder WebP (kein HEIC, kein SVG).' }
		};
	}
	// Uploads begrenzen: je Person einer gleichzeitig, 60 in 10 Minuten
	if (uploading.has(who.personId)) {
		return { ok: false, errors: { photo: 'Es läuft schon ein Upload. Bitte kurz warten.' } };
	}
	if (uploadLimiter.acquire(who.personId) > 0) {
		return {
			ok: false,
			errors: { photo: 'Zu viele Fotos in kurzer Zeit. Bitte später noch einmal.' }
		};
	}
	uploading.add(who.personId);
	try {
		return await storePhoto(who, areaId, itemId, bytes, kind);
	} finally {
		uploading.delete(who.personId);
	}
}

const uploading = new Set<string>();
const uploadLimiter = new AttemptLimiter({ limit: 60, windowMs: 10 * 60_000 });

async function storePhoto(
	who: Who,
	areaId: string,
	itemId: string,
	bytes: Uint8Array,
	kind: 'jpeg' | 'png' | 'webp'
): Promise<Result> {
	const fileId = randomUUID();
	const incoming = join(filesDir(), 'incoming');
	await mkdir(incoming, { recursive: true, mode: 0o700 });
	const tmp = join(incoming, `${fileId}.part`);
	await writeFile(tmp, bytes, { mode: 0o600, flag: 'wx' });
	const res = await scoped(who.personId, async (tx) => {
		const [it] = await tx
			.select({ id: items.id })
			.from(items)
			.where(and(eq(items.id, itemId), eq(items.areaId, areaId)))
			.for('update');
		if (!it) return nichtGefunden(areaId);
		const [{ n }] = await tx
			.select({ n: count() })
			.from(itemPhotos)
			.where(eq(itemPhotos.itemId, itemId));
		if (n >= MAX_PHOTOS) return fotosJe(areaId);
		await tx
			.insert(files)
			.values({ id: fileId, areaId, mime: `image/${kind}`, size: bytes.byteLength });
		await tx.insert(itemPhotos).values({ areaId, itemId, fileId, sort: n });
		await tx.insert(itemEvents).values({
			areaId,
			itemId,
			kind: 'photo',
			details: { added: true },
			personId: who.personId
		});
		return null;
	}).catch(async (e) => {
		await rm(tmp, { force: true });
		const err = e as { code?: string; cause?: { code?: string } };
		// Höchstzahl in der Datenbank (gleichzeitige Uploads)
		if ((err.cause?.code ?? err.code) === '23514') return fotosJe(areaId);
		throw e;
	});
	if (res) {
		await rm(tmp, { force: true });
		return { ok: false, errors: { photo: res } };
	}
	// erst nach dem Eintrag sichtbar für den Worker
	await rename(tmp, join(incoming, fileId));
	await audit({
		category: 'admin',
		action: 'item.photo_added',
		actorId: who.personId,
		areaId,
		entityType: 'item',
		entityId: itemId,
		details: { fileId, bytes: bytes.byteLength },
		ip: who.ip
	});
	return { ok: true };
}

export async function removePhoto(
	who: Who,
	areaId: string,
	itemId: string,
	fileId: string
): Promise<Result> {
	if (!isUuid(itemId) || !isUuid(fileId))
		return { ok: false, errors: { photo: 'Foto nicht gefunden.' } };
	const removed = await scoped(who.personId, async (tx) => {
		const rows = await tx
			.delete(itemPhotos)
			.where(
				and(
					eq(itemPhotos.itemId, itemId),
					eq(itemPhotos.fileId, fileId),
					eq(itemPhotos.areaId, areaId)
				)
			)
			.returning({ id: itemPhotos.id });
		if (!rows.length) return false;
		await tx.insert(itemEvents).values({
			areaId,
			itemId,
			kind: 'photo',
			details: { removed: true },
			personId: who.personId
		});
		return true;
	});
	if (!removed) return { ok: false, errors: { photo: 'Foto nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'item.photo_removed',
		actorId: who.personId,
		areaId,
		entityType: 'item',
		entityId: itemId,
		details: { fileId },
		ip: who.ip
	});
	return { ok: true };
}

/**
 * Datei zur Auslieferung: nur verarbeitete Fotos eines Teils oder eines
 * Änderungsscheins (Original und markierte Fassung), die die Person lesen darf (RLS).
 */
export async function fileForServe(personId: string, fileId: string) {
	if (!isUuid(fileId)) return null;
	return scoped(personId, async (tx) => {
		const [f] = await tx
			.select({ sha256: files.sha256, status: files.status })
			.from(files)
			.where(
				and(
					eq(files.id, fileId),
					sql`(exists (select 1 from item_photo p where p.file_id = ${files.id})
						or exists (select 1 from repair_order r where r.photo_file_id = ${files.id} or r.marked_file_id = ${files.id}))`
				)
			);
		return f && f.status === 'ready' && f.sha256 ? { sha256: f.sha256 } : null;
	});
}

/** Ist ein Suchschlüssel im Bereich schon vergeben (Träger, Fach, Teil, Mengenartikel)? */
export async function codeTaken(tx: ScopedTx, areaId: string, key: string): Promise<boolean> {
	const rows = (await tx.execute(sql`
		select 1 from carrier where area_id = ${areaId} and search_key = ${key}
		union all select 1 from item where area_id = ${areaId} and search_key = ${key}
		union all select 1 from stock_item where area_id = ${areaId} and search_key = ${key}
		union all select 1 from location where area_id = ${areaId} and kind = 'slot' and search_key = ${key}
		limit 1`)) as unknown as unknown[];
	return rows.length > 0;
}

/**
 * Nächste freie Kennung einer Art: belegte Nummern (z. B. durch ein vorhandenes
 * Etikett) werden übersprungen, damit die Vergabe nie hängen bleibt.
 */
export async function nextFreeCode(
	tx: ScopedTx,
	areaId: string,
	type: { id: string; prefix: string; separator: string; digits: number }
): Promise<string | null> {
	for (let i = 0; i < 50; i++) {
		const [{ n }] = (await tx.execute(
			sql`select bestand_next_number(${type.id}) as n`
		)) as unknown as { n: number }[];
		const code = itemCode(type.prefix, type.separator as '' | '-', type.digits, n);
		if (!(await codeTaken(tx, areaId, searchKey(code)))) return code;
	}
	return null;
}

/** Eigene Kennung (vorhandenes Etikett): nur ASCII, damit Doppelgänger ausgeschlossen sind. */
export const OWN_CODE = /^[A-Za-z0-9][A-Za-z0-9 .-]{0,19}$/;
