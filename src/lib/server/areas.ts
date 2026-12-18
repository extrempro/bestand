/**
 * Bereiche aus Sicht einer Person. Über scoped(): Die Datenbank liefert nur
 * Bereiche, in denen die Person eine Rolle hat (Richtlinie area_select).
 */
import { asc, eq, sql } from 'drizzle-orm';
import { scoped } from './db/index.ts';
import { areaDocuments, areas } from './db/schema.ts';

export interface AreaSummary {
	id: string;
	slug: string;
	name: string;
	profiles: string[];
	/** Kennfarbe (#rrggbb) oder leer */
	farbe: string;
}

export function visibleAreas(personId: string): Promise<AreaSummary[]> {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: areas.id,
				slug: areas.slug,
				name: areas.name,
				profiles: areas.profiles,
				farbe: sql<string>`coalesce(${areaDocuments.color}, '')`
			})
			.from(areas)
			.leftJoin(areaDocuments, eq(areaDocuments.areaId, areas.id))
			.orderBy(asc(areas.name))
	);
}

export async function visibleAreaBySlug(
	personId: string,
	slug: string
): Promise<AreaSummary | null> {
	if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
	const [row] = await scoped(personId, (tx) =>
		tx
			.select({
				id: areas.id,
				slug: areas.slug,
				name: areas.name,
				profiles: areas.profiles,
				farbe: sql<string>`coalesce(${areaDocuments.color}, '')`
			})
			.from(areas)
			.leftJoin(areaDocuments, eq(areaDocuments.areaId, areas.id))
			.where(eq(areas.slug, slug))
	);
	return row ?? null;
}
