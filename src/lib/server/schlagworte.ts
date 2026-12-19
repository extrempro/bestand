/**
 * Schlagworte mit Gruppen und Vorschlägen (seit 0.53.0, Spec Kap. 8):
 * Gruppen pflegt die Bereichsverwaltung; „Bearbeiten“ schlägt neue Schlagworte
 * vor (gelten sofort, die Verwaltung übernimmt, ordnet zu oder führt zusammen).
 * Alles über scoped() (RLS). Schlagworte werden nie gelöscht, nur ausgeblendet.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import { cleanLabel } from '../lager.ts';
import { gleiches } from '../schlagworte.ts';
import { audit } from './audit.ts';
import { scoped } from './db/index.ts';
import { catalogEntries, tagGroups } from './db/schema.ts';
import { isUniqueViolation, MAX_ENTRIES_PER_CATALOG } from './einstellungen.ts';
import { isUuid, type Result, type Who } from './lager.ts';
import { AttemptLimiter } from './rate-limit.ts';

export const MAX_GROUPS = 30;
/** Offene Vorschläge je Bereich: darüber erst übernehmen oder zusammenführen */
export const MAX_OPEN_PROPOSALS = 50;

/** Zählen und Anlegen je Bereich nacheinander (sonst überschreiten parallele Anfragen die Grenzen) */
const sperre = (tx: Parameters<Parameters<typeof scoped>[1]>[0], art: string, areaId: string) =>
	tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`bestand-${art}:${areaId}`}, 0))`);
/** Vorschläge je Person: 20 in der Stunde */
export const proposeLimiter = new AttemptLimiter({ limit: 20, windowMs: 60 * 60_000 });

/** Übersicht für die Einstellungen: Gruppen, Schlagworte mit Zahl der Teile, Vorschläge */
export async function loadTagAdmin(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const groups = await tx
			.select({ id: tagGroups.id, name: tagGroups.name, sort: tagGroups.sort })
			.from(tagGroups)
			.where(eq(tagGroups.areaId, areaId))
			.orderBy(asc(tagGroups.sort), asc(tagGroups.name));
		const tags = await tx
			.select({
				id: catalogEntries.id,
				label: catalogEntries.label,
				groupId: catalogEntries.groupId,
				active: catalogEntries.active,
				proposed: catalogEntries.proposed,
				uses: sql<number>`(select count(*)::int from item i where i.area_id = catalog_entry.area_id and catalog_entry.id = any(i.tag_ids) and i.status <> 'retired')`
			})
			.from(catalogEntries)
			.where(and(eq(catalogEntries.areaId, areaId), eq(catalogEntries.catalog, 'tag')))
			.orderBy(asc(catalogEntries.sort), asc(catalogEntries.label));
		return { groups, tags };
	});
}

async function groupExists(personId: string, areaId: string, id: string) {
	const rows = await scoped(personId, (tx) =>
		tx
			.select({ id: tagGroups.id })
			.from(tagGroups)
			.where(and(eq(tagGroups.id, id), eq(tagGroups.areaId, areaId)))
	);
	return rows.length > 0;
}

export async function createGroup(who: Who, areaId: string, name: string): Promise<Result> {
	const n = cleanLabel(name, 40);
	if (!n) return { ok: false, errors: { name: 'Bitte einen Namen.' } };
	const r = await scoped(who.personId, async (tx) => {
		await sperre(tx, 'tag_group', areaId);
		const [{ count, max }] = await tx
			.select({
				count: sql<number>`count(*)::int`,
				max: sql<number>`coalesce(max(${tagGroups.sort}), 0)::int`
			})
			.from(tagGroups)
			.where(eq(tagGroups.areaId, areaId));
		if (count >= MAX_GROUPS) return 'voll' as const;
		await tx.insert(tagGroups).values({ areaId, name: n, sort: max + 1 });
		return 'ok' as const;
	}).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (r === 'dup') return { ok: false, errors: { name: 'Diese Gruppe gibt es schon.' } };
	if (r === 'voll') return { ok: false, errors: { name: `Höchstens ${MAX_GROUPS} Gruppen.` } };
	await audit({
		category: 'admin',
		action: 'settings.tag_group_added',
		actorId: who.personId,
		areaId,
		entityType: 'tag_group',
		details: { name: n },
		ip: who.ip
	});
	return { ok: true };
}

export async function renameGroup(
	who: Who,
	areaId: string,
	id: string,
	name: string
): Promise<Result> {
	const n = cleanLabel(name, 40);
	if (!isUuid(id)) return { ok: false, errors: { name: 'Gruppe nicht gefunden.' } };
	if (!n) return { ok: false, errors: { name: 'Bitte einen Namen.' } };
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(tagGroups)
			.set({ name: n })
			.where(and(eq(tagGroups.id, id), eq(tagGroups.areaId, areaId)))
			.returning({ id: tagGroups.id })
	).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (rows === 'dup') return { ok: false, errors: { name: 'Diese Gruppe gibt es schon.' } };
	if (!rows.length) return { ok: false, errors: { name: 'Gruppe nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.tag_group_changed',
		actorId: who.personId,
		areaId,
		entityType: 'tag_group',
		entityId: id,
		details: { name: n },
		ip: who.ip
	});
	return { ok: true };
}

/** Reihenfolge: eine Gruppe nach oben oder unten (Alternative zum Ziehen) */
export async function moveGroup(
	who: Who,
	areaId: string,
	id: string,
	richtung: 'hoch' | 'runter'
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { form: 'Gruppe nicht gefunden.' } };
	const ok = await scoped(who.personId, async (tx) => {
		const all = await tx
			.select({ id: tagGroups.id })
			.from(tagGroups)
			.where(eq(tagGroups.areaId, areaId))
			.orderBy(asc(tagGroups.sort), asc(tagGroups.name));
		const i = all.findIndex((g) => g.id === id);
		if (i < 0) return false;
		const j = richtung === 'hoch' ? i - 1 : i + 1;
		if (j < 0 || j >= all.length) return true;
		[all[i], all[j]] = [all[j], all[i]];
		for (const [k, g] of all.entries())
			await tx
				.update(tagGroups)
				.set({ sort: k + 1 })
				.where(and(eq(tagGroups.id, g.id), eq(tagGroups.areaId, areaId)));
		return true;
	});
	if (!ok) return { ok: false, errors: { form: 'Gruppe nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.tag_group_moved',
		actorId: who.personId,
		areaId,
		entityType: 'tag_group',
		entityId: id,
		details: { direction: richtung },
		ip: who.ip
	});
	return { ok: true };
}

/** Gruppe löschen: ihre Schlagworte bleiben, dann ohne Gruppe */
export async function deleteGroup(who: Who, areaId: string, id: string): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { form: 'Gruppe nicht gefunden.' } };
	const rows = await scoped(who.personId, (tx) =>
		tx
			.delete(tagGroups)
			.where(and(eq(tagGroups.id, id), eq(tagGroups.areaId, areaId)))
			.returning({ name: tagGroups.name })
	);
	if (!rows.length) return { ok: false, errors: { form: 'Gruppe nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.tag_group_deleted',
		actorId: who.personId,
		areaId,
		entityType: 'tag_group',
		entityId: id,
		details: { name: rows[0].name },
		ip: who.ip
	});
	return { ok: true };
}

/**
 * Schlagwort anlegen (Bereichsverwaltung) oder vorschlagen (Bearbeiten).
 * Gibt es schon eines mit gleicher Vergleichsform, wird dieses zurückgegeben.
 */
export async function addTag(
	who: Who,
	areaId: string,
	label: string,
	opts: { proposal: boolean; groupId?: string }
): Promise<Result<{ id: string; label: string; existing: boolean }>> {
	const l = cleanLabel(label, 40);
	if (!l) return { ok: false, errors: { label: 'Bitte ein Schlagwort.' } };
	if (opts.groupId && !isUuid(opts.groupId))
		return { ok: false, errors: { gruppe: 'Gruppe nicht gefunden.' } };
	if (opts.proposal && proposeLimiter.acquire(who.personId) > 0)
		return { ok: false, errors: { label: 'Zu viele Vorschläge. Bitte später noch einmal.' } };
	const r = await scoped(who.personId, async (tx) => {
		await sperre(tx, 'tag', areaId);
		const vorhanden = await tx
			.select({
				id: catalogEntries.id,
				label: catalogEntries.label,
				active: catalogEntries.active,
				proposed: catalogEntries.proposed
			})
			.from(catalogEntries)
			.where(and(eq(catalogEntries.areaId, areaId), eq(catalogEntries.catalog, 'tag')));
		const gleich = gleiches(
			vorhanden.filter((v) => v.active),
			l
		);
		if (gleich) return { id: gleich.id, label: gleich.label, existing: true };
		// ausgeblendet mit gleichem Namen: nicht neu anlegen (Name ist eindeutig)
		if (gleiches(vorhanden, l)) return 'ausgeblendet' as const;
		// nur angebotene zählen: Ausblenden und Zusammenführen geben wieder Platz frei
		const aktiv = vorhanden.filter((v) => v.active);
		if (aktiv.length >= MAX_ENTRIES_PER_CATALOG) return 'voll' as const;
		if (opts.proposal && aktiv.filter((v) => v.proposed).length >= MAX_OPEN_PROPOSALS)
			return 'vorschlaege' as const;
		const [row] = await tx
			.insert(catalogEntries)
			.values({
				areaId,
				catalog: 'tag',
				label: l,
				sort: vorhanden.length + 1,
				proposed: opts.proposal,
				proposedBy: opts.proposal ? who.personId : null,
				groupId: opts.proposal ? null : (opts.groupId ?? null)
			})
			.returning({ id: catalogEntries.id, label: catalogEntries.label });
		return { ...row, existing: false };
	}).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		// Gruppe aus einem anderen Bereich: Fremdschlüssel
		if ((err as { code?: string; cause?: { code?: string } })?.cause?.code === '23503')
			return 'gruppe' as const;
		throw err;
	});
	if (r === 'dup') return { ok: false, errors: { label: 'Dieses Schlagwort gibt es schon.' } };
	if (r === 'gruppe') return { ok: false, errors: { gruppe: 'Gruppe nicht gefunden.' } };
	if (r === 'ausgeblendet')
		return {
			ok: false,
			errors: {
				label: 'Dieses Schlagwort ist ausgeblendet. Die Bereichsverwaltung kann es zeigen.'
			}
		};
	if (r === 'voll')
		return { ok: false, errors: { label: `Höchstens ${MAX_ENTRIES_PER_CATALOG} Schlagworte.` } };
	if (r === 'vorschlaege')
		return {
			ok: false,
			errors: {
				label: 'Es warten schon viele Vorschläge. Die Bereichsverwaltung muss sie erst ansehen.'
			}
		};
	if (!r.existing)
		await audit({
			category: 'admin',
			action: opts.proposal ? 'settings.tag_proposed' : 'settings.tag_added',
			actorId: who.personId,
			areaId,
			entityType: 'catalog_entry',
			entityId: r.id,
			details: { label: r.label },
			ip: who.ip
		});
	return { ok: true, ...r };
}

/** Schlagwort ändern: Name, Gruppe, angeboten; übernimmt einen Vorschlag */
export async function updateTag(
	who: Who,
	areaId: string,
	id: string,
	input: { label: string; groupId: string; active: boolean }
): Promise<Result> {
	if (!isUuid(id)) return { ok: false, errors: { label: 'Schlagwort nicht gefunden.' } };
	const label = cleanLabel(input.label, 40);
	if (!label) return { ok: false, errors: { label: 'Bitte ein Schlagwort.' } };
	const groupId = input.groupId || null;
	if (groupId && (!isUuid(groupId) || !(await groupExists(who.personId, areaId, groupId))))
		return { ok: false, errors: { gruppe: 'Gruppe nicht gefunden.' } };
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(catalogEntries)
			.set({ label, groupId, active: input.active, proposed: false })
			.where(
				and(
					eq(catalogEntries.id, id),
					eq(catalogEntries.areaId, areaId),
					eq(catalogEntries.catalog, 'tag')
				)
			)
			.returning({ id: catalogEntries.id })
	).catch((err) => {
		if (isUniqueViolation(err)) return 'dup' as const;
		throw err;
	});
	if (rows === 'dup') return { ok: false, errors: { label: 'Dieses Schlagwort gibt es schon.' } };
	if (!rows.length) return { ok: false, errors: { label: 'Schlagwort nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.catalog_changed',
		actorId: who.personId,
		areaId,
		entityType: 'catalog_entry',
		entityId: id,
		details: { label, groupId, active: input.active },
		ip: who.ip
	});
	return { ok: true };
}

/**
 * Zusammenführen: Alle Teile mit „von“ bekommen „nach“ (ohne Doppelte),
 * „von“ wird ausgeblendet. Nur Bereichsverwaltung (RLS auf item und catalog_entry).
 */
export async function mergeTag(
	who: Who,
	areaId: string,
	von: string,
	nach: string
): Promise<Result<{ teile: number }>> {
	if (!isUuid(von) || !isUuid(nach) || von === nach)
		return { ok: false, errors: { ziel: 'Bitte ein anderes Schlagwort als Ziel.' } };
	let r: string[] | null;
	try {
		r = await mergeIn(who, areaId, von, nach);
	} catch (e) {
		// Ohne Recht an den Schlagworten (RLS) ist das Ausblenden leer: alles zurückgerollt
		if (e instanceof KeinRecht) return { ok: false, errors: { ziel: 'Keine Berechtigung.' } };
		throw e;
	}
	if (r === null) return { ok: false, errors: { ziel: 'Schlagwort nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'settings.tag_merged',
		actorId: who.personId,
		areaId,
		entityType: 'catalog_entry',
		entityId: von,
		details: { into: nach, items: r.length, itemIds: r.slice(0, 500) },
		ip: who.ip
	});
	return { ok: true, teile: r.length };
}

class KeinRecht extends Error {}

function mergeIn(who: Who, areaId: string, von: string, nach: string) {
	return scoped(who.personId, async (tx) => {
		const beide = await tx
			.select({ id: catalogEntries.id, active: catalogEntries.active })
			.from(catalogEntries)
			.where(
				and(
					eq(catalogEntries.areaId, areaId),
					eq(catalogEntries.catalog, 'tag'),
					sql`${catalogEntries.id} in (${von}::uuid, ${nach}::uuid)`
				)
			);
		if (beide.length !== 2 || !beide.find((b) => b.id === nach)?.active) return null;
		const teile = await tx.execute<{ id: string }>(
			sql`update item set tag_ids = (select array_agg(distinct x) from unnest(array_replace(tag_ids, ${von}::uuid, ${nach}::uuid)) as x),
				updated_at = now()
				where area_id = ${areaId} and ${von}::uuid = any(tag_ids) returning id`
		);
		const aus = await tx
			.update(catalogEntries)
			.set({ active: false, proposed: false })
			.where(and(eq(catalogEntries.id, von), eq(catalogEntries.areaId, areaId)))
			.returning({ id: catalogEntries.id });
		if (!aus.length) throw new KeinRecht();
		return teile.map((x) => x.id);
	});
}
