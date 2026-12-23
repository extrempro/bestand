/**
 * Projekte an Teilen (Spec Kap. 6.1, 6.5; seit 0.69.0): welche Projekte zur Wahl
 * stehen, Zuordnung eines Teils ändern, Teile je Projekt zählen. Alles über
 * scoped() (RLS): Gäste sehen keine Zuordnung, andere Bereiche auch nicht.
 */
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { scoped, type ScopedTx } from './db/index.ts';
import { areas, itemProjects, items, projectLabels, projects } from './db/schema.ts';
import { isUuid } from './lager.ts';

/** Auswahl nicht (mehr) möglich; nimmt die ganze Änderung am Teil zurück */
export class ProjectError extends Error {}

/** So viele Projekte darf ein Teil haben */
export const MAX_ITEM_PROJECTS = 20;

const dbCode = (err: unknown) => {
	const e = err as { code?: string; cause?: { code?: string } };
	return e?.cause?.code ?? e?.code;
};

const columns = {
	id: projects.id,
	title: projects.title,
	code: projectLabels.shortCode,
	ended: projects.ended
};

/** Offene Projekte für die Wahl beim Erfassen und Ändern. */
export function openProjects(personId: string) {
	return scoped(personId, (tx) =>
		tx
			.select(columns)
			.from(projects)
			.leftJoin(projectLabels, eq(projectLabels.projectId, projects.id))
			.where(and(isNull(projects.mergedIntoId), eq(projects.ended, false)))
			.orderBy(asc(projects.title))
			.limit(500)
	);
}

/** Projekte, die im Bereich an mindestens einem Teil stehen (Filter der Liste). */
export function usedProjects(personId: string, areaId: string) {
	return scoped(personId, (tx) =>
		tx
			.select(columns)
			.from(projects)
			.leftJoin(projectLabels, eq(projectLabels.projectId, projects.id))
			.where(
				inArray(
					projects.id,
					tx
						.select({ id: itemProjects.projectId })
						.from(itemProjects)
						.where(eq(itemProjects.areaId, areaId))
				)
			)
			.orderBy(asc(projects.ended), asc(projects.title))
			.limit(500)
	);
}

/** Projekte eines Teils (innerhalb einer Abfrage von getItem). */
export function projectsOfItem(tx: ScopedTx, itemId: string) {
	return tx
		.select(columns)
		.from(itemProjects)
		.innerJoin(projects, eq(projects.id, itemProjects.projectId))
		.leftJoin(projectLabels, eq(projectLabels.projectId, projects.id))
		.where(eq(itemProjects.itemId, itemId))
		.orderBy(asc(projects.ended), asc(projects.title));
}

/**
 * Zuordnung eines Teils auf genau diese Projekte setzen. Neu wählbar sind nur
 * offene Projekte; beendete bleiben, wenn sie schon zugeordnet sind.
 * ProjectError, wenn eines davon nicht (mehr) wählbar ist, auch wenn es gerade
 * zusammengeführt wurde. Ergebnis: was dazukam und wegfiel (fürs Protokoll).
 */
export async function setItemProjects(
	tx: ScopedTx,
	areaId: string,
	itemId: string,
	raw: string[]
): Promise<{ added: string[]; removed: string[] }> {
	const wanted = [...new Set(raw.map((v) => v.toLowerCase()))];
	if (wanted.length > MAX_ITEM_PROJECTS || !wanted.every(isUuid)) throw new ProjectError();
	const current = (
		await tx
			.select({ id: itemProjects.projectId })
			.from(itemProjects)
			.where(eq(itemProjects.itemId, itemId))
	).map((r) => r.id);
	const added = wanted.filter((id) => !current.includes(id));
	const removed = current.filter((id) => !wanted.includes(id));
	if (added.length) {
		const open = await tx
			.select({ id: projects.id })
			.from(projects)
			.where(
				and(inArray(projects.id, added), isNull(projects.mergedIntoId), eq(projects.ended, false))
			);
		if (open.length !== added.length) throw new ProjectError();
		await tx
			.insert(itemProjects)
			.values(added.map((projectId) => ({ itemId, projectId, areaId })))
			.onConflictDoNothing()
			.catch((err: unknown) => {
				// Trigger bestand_check_project_open: inzwischen zusammengeführt
				if (dbCode(err) === '23514') throw new ProjectError();
				throw err;
			});
	}
	if (removed.length)
		await tx
			.delete(itemProjects)
			.where(and(eq(itemProjects.itemId, itemId), inArray(itemProjects.projectId, removed)));
	return { added, removed };
}

/** Teile eines Projekts je Bereich zählen (ohne ausgesonderte), nur Bereiche der Person. */
export function itemsPerArea(personId: string, projectId: string) {
	return scoped(personId, (tx) =>
		tx
			.select({ slug: areas.slug, name: areas.name, n: sql<number>`count(*)::int` })
			.from(itemProjects)
			.innerJoin(items, eq(items.id, itemProjects.itemId))
			.innerJoin(areas, eq(areas.id, itemProjects.areaId))
			.where(and(eq(itemProjects.projectId, projectId), sql`${items.status} <> 'retired'`))
			.groupBy(areas.slug, areas.name)
			.orderBy(asc(areas.name))
	);
}
