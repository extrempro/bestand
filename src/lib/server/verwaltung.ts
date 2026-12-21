/**
 * Verwaltung für System-Admins (Spec Kap. 8): Bereiche und Zuordnung
 * Entra-Gruppe → Rolle je Bereich. Läuft über den Besitzer der Datenbank;
 * das Recht prüft die Route (requireSystemAdmin) vor jedem Aufruf.
 */
import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';
import { PROFILES, type Profile } from '../bereich.ts';
import { cleanLabel } from '../lager.ts';
import { isAreaRole, type AreaRole } from '../roles.ts';
import { audit } from './audit.ts';
import { guidOrNull } from './auth/entra.ts';
import { db } from './db/index.ts';
import { areaRoleMappings, areas, auditLog, personAreaRoles, persons } from './db/schema.ts';

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export function listAreas() {
	return db
		.select({
			id: areas.id,
			slug: areas.slug,
			name: areas.name,
			profiles: areas.profiles,
			active: areas.active
		})
		.from(areas)
		.orderBy(asc(areas.name));
}

/**
 * Bereiche mit Zahl der Personen (gültige Rollen) und den Namen der Bereichsverwaltung
 * (aktive Personen, gültige Rolle); seit 0.63.0 für die Tabelle der Verwaltung.
 */
export async function bereicheMitStand() {
	const rows = await db.execute<{
		id: string;
		personen: number;
		verwaltung: string[] | null;
	}>(sql`
		select a.id,
			(select count(distinct r.person_id) from person_area_role r join person p on p.id = r.person_id
				where r.area_id = a.id and p.status = 'active'
				and (r.valid_until is null or r.valid_until > now()))::int as personen,
			(select array_agg(distinct p.display_name order by p.display_name) from person_area_role r
				join person p on p.id = r.person_id
				where r.area_id = a.id and r.role::text = 'verwaltung' and p.status = 'active'
				and (r.valid_until is null or r.valid_until > now())) as verwaltung
		from area a`);
	const stand = new Map(rows.map((r) => [r.id, r]));
	return (await listAreas()).map((a) => ({
		...a,
		personen: stand.get(a.id)?.personen ?? 0,
		verwaltung: stand.get(a.id)?.verwaltung ?? []
	}));
}

export type FieldErrors = Record<string, string>;

export async function createArea(
	input: { name: string; slug: string },
	actor: { personId: string; ip: string }
): Promise<{ ok: true; id: string } | { ok: false; errors: FieldErrors }> {
	const name = cleanLabel(input.name, 61);
	const slug = input.slug.trim().toLowerCase();
	const errors: FieldErrors = {};
	if (name.length < 2 || name.length > 60) errors.name = 'Bitte 2 bis 60 Zeichen.';
	if (!SLUG.test(slug)) errors.slug = 'Nur a–z, 0–9 und Bindestrich, höchstens 40 Zeichen.';
	if (Object.keys(errors).length) return { ok: false, errors };

	const [taken] = await db.select({ id: areas.id }).from(areas).where(eq(areas.slug, slug));
	if (taken) return { ok: false, errors: { slug: 'Diesen Kurznamen gibt es schon.' } };
	const [row] = await db.insert(areas).values({ name, slug }).returning({ id: areas.id });
	await audit({
		category: 'admin',
		action: 'area.created',
		actorId: actor.personId,
		areaId: row.id,
		entityType: 'area',
		entityId: row.id,
		ip: actor.ip
	});
	return { ok: true, id: row.id };
}

/**
 * Name, Profile und Aktiv-Schalter ändern. Der Kurzname bleibt, damit Adressen
 * und Etiketten gültig bleiben. Ein inaktiver Bereich ist für niemanden sichtbar
 * (bestand_area_roles prüft area.active).
 */
export async function updateArea(
	id: string,
	input: { name: string; profiles: string[]; active: boolean },
	actor: { personId: string; ip: string }
): Promise<{ ok: true } | { ok: false; errors: FieldErrors }> {
	if (!/^[0-9a-f-]{36}$/i.test(id))
		return { ok: false, errors: { name: 'Bereich nicht gefunden.' } };
	const name = cleanLabel(input.name, 61);
	if (name.length < 2 || name.length > 60)
		return { ok: false, errors: { name: 'Bitte 2 bis 60 Zeichen.' } };
	const profiles = [...new Set(input.profiles)];
	if (profiles.some((p) => !PROFILES.includes(p as Profile))) {
		return { ok: false, errors: { profiles: 'Unbekanntes Profil.' } };
	}
	const rows = await db
		.update(areas)
		.set({ name, profiles, active: input.active })
		.where(eq(areas.id, id))
		.returning({ id: areas.id });
	if (!rows.length) return { ok: false, errors: { name: 'Bereich nicht gefunden.' } };
	await audit({
		category: 'admin',
		action: 'area.changed',
		actorId: actor.personId,
		areaId: id,
		entityType: 'area',
		entityId: id,
		details: { name, profiles, active: input.active },
		ip: actor.ip
	});
	return { ok: true };
}

export function listMappings() {
	return db
		.select({
			id: areaRoleMappings.id,
			groupId: areaRoleMappings.groupId,
			role: areaRoleMappings.role,
			areaId: areas.id,
			areaName: areas.name
		})
		.from(areaRoleMappings)
		.innerJoin(areas, eq(areas.id, areaRoleMappings.areaId))
		.orderBy(asc(areas.name), asc(areaRoleMappings.role), asc(areaRoleMappings.groupId));
}

export async function createMapping(
	input: { groupId: string; areaId: string; role: string },
	actor: { personId: string; ip: string }
): Promise<{ ok: true } | { ok: false; errors: FieldErrors }> {
	const errors: FieldErrors = {};
	const groupId = guidOrNull(input.groupId);
	if (!groupId) errors.groupId = 'Bitte die Objekt-ID der Gruppe aus Entra (GUID).';
	if (!isAreaRole(input.role) || input.role === 'gast') errors.role = 'Bitte eine Rolle wählen.';
	const areaId = guidOrNull(input.areaId);
	const [area] = areaId
		? await db.select({ id: areas.id }).from(areas).where(eq(areas.id, areaId))
		: [];
	if (!area) errors.areaId = 'Bitte einen Bereich wählen.';
	if (Object.keys(errors).length || !groupId || !area) return { ok: false, errors };
	const role = input.role as AreaRole;

	const inserted = await db
		.insert(areaRoleMappings)
		.values({ groupId, areaId: area.id, role, createdBy: actor.personId })
		.onConflictDoNothing()
		.returning({ id: areaRoleMappings.id });
	if (inserted.length === 0) {
		return { ok: false, errors: { groupId: 'Diese Zuordnung gibt es schon.' } };
	}
	await audit({
		category: 'security',
		action: 'role_mapping.created',
		actorId: actor.personId,
		areaId: area.id,
		entityType: 'area_role_mapping',
		entityId: inserted[0].id,
		details: { groupId, role },
		ip: actor.ip
	});
	return { ok: true };
}

/**
 * Entfernt eine Zuordnung. Die daraus stammenden Rollen enden sofort, nicht
 * erst bei der nächsten Anmeldung.
 */
export async function deleteMapping(
	id: string,
	actor: { personId: string; ip: string }
): Promise<boolean> {
	const mappingId = guidOrNull(id);
	if (!mappingId) return false;
	const removed = await db.transaction(async (tx) => {
		const [m] = await tx
			.delete(areaRoleMappings)
			.where(eq(areaRoleMappings.id, mappingId))
			.returning();
		if (!m) return null;
		await tx
			.delete(personAreaRoles)
			.where(
				and(
					eq(personAreaRoles.areaId, m.areaId),
					eq(personAreaRoles.role, m.role),
					eq(personAreaRoles.groupId, m.groupId)
				)
			);
		return m;
	});
	if (!removed) return false;
	await audit({
		category: 'security',
		action: 'role_mapping.deleted',
		actorId: actor.personId,
		areaId: removed.areaId,
		entityType: 'area_role_mapping',
		entityId: removed.id,
		details: { groupId: removed.groupId, role: removed.role },
		ip: actor.ip
	});
	return true;
}

/** Einträge des Protokolls, neueste zuerst, mit Namen der handelnden Person; optional vor einer ID. */
export function listAudit(limit = 200, beforeId?: number) {
	return db
		.select({
			id: auditLog.id,
			at: auditLog.at,
			category: auditLog.category,
			action: auditLog.action,
			actor: persons.displayName,
			area: areas.name,
			details: auditLog.details,
			ipPrefix: auditLog.ipPrefix
		})
		.from(auditLog)
		.leftJoin(persons, eq(persons.id, auditLog.actorId))
		.leftJoin(areas, eq(areas.id, auditLog.areaId))
		.where(beforeId ? lt(auditLog.id, beforeId) : undefined)
		.orderBy(desc(auditLog.id))
		.limit(limit);
}
