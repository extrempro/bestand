/**
 * Umstieg von Entra-Gruppen auf Rollen in der App (seit 0.61.0, Spec „Rollen in der App“).
 *
 * „Rollen übernehmen“ macht aus jeder Rolle aus einer Gruppe eine in der App vergebene
 * (unbefristet, vergeben von der handelnden Person), löscht die Gruppenrollen und alle
 * Zuordnungen. Danach liest die Anmeldung keine Bereichsrollen mehr aus Gruppen; die
 * Admin-Gruppe für System-Admins bleibt. Neue Zuordnungen gibt es nicht mehr.
 *
 * Grundlage ist der Stand der letzten Anmeldung jeder Person: Wer sich nie angemeldet hat,
 * hat keine Gruppenrolle und bekommt nichts.
 */
import { asc, eq, ne, sql } from 'drizzle-orm';
import { isAreaRole, type AreaRole } from '../roles.ts';
import { audit } from './audit.ts';
import { db } from './db/index.ts';
import { APP_GRANT, areaRoleMappings, areas, personAreaRoles } from './db/schema.ts';
import type { Who } from './personen.ts';

export interface UmstiegZeile {
	areaName: string;
	role: AreaRole;
	/** Personen mit dieser Rolle aus einer Gruppe */
	personen: number;
	/** davon schon in der App vergeben (bleibt, wie es ist) */
	schonInApp: number;
}

export interface UmstiegVorschau {
	zuordnungen: number;
	gruppenrollen: number;
	personen: number;
	zeilen: UmstiegZeile[];
}

export async function umstiegVorschau(): Promise<UmstiegVorschau> {
	const [[z], [g], rows] = await Promise.all([
		db.select({ n: sql<number>`count(*)::int` }).from(areaRoleMappings),
		db
			.select({
				n: sql<number>`count(*)::int`,
				p: sql<number>`count(distinct ${personAreaRoles.personId})::int`
			})
			.from(personAreaRoles)
			.where(ne(personAreaRoles.groupId, APP_GRANT)),
		db
			.select({
				areaName: areas.name,
				role: personAreaRoles.role,
				personen: sql<number>`count(distinct ${personAreaRoles.personId})::int`,
				schonInApp: sql<number>`count(distinct ${personAreaRoles.personId}) filter (where exists (
					select 1 from person_area_role a where a.person_id = ${personAreaRoles.personId}
					and a.area_id = ${personAreaRoles.areaId} and a.role = ${personAreaRoles.role}
					and a.group_id = ${APP_GRANT}))::int`
			})
			.from(personAreaRoles)
			.innerJoin(areas, eq(areas.id, personAreaRoles.areaId))
			.where(ne(personAreaRoles.groupId, APP_GRANT))
			.groupBy(areas.name, personAreaRoles.role)
			.orderBy(asc(areas.name), asc(personAreaRoles.role))
	]);
	return {
		zuordnungen: z?.n ?? 0,
		gruppenrollen: g?.n ?? 0,
		personen: g?.p ?? 0,
		zeilen: rows.filter((r) => isAreaRole(r.role)) as UmstiegZeile[]
	};
}

/** Gibt es noch etwas umzustellen? (Kachel in der Verwaltung) */
export async function umstiegOffen(): Promise<boolean> {
	const v = await umstiegVorschau();
	return v.zuordnungen > 0 || v.gruppenrollen > 0;
}

/**
 * Rollen übernehmen. Eine Transaktion: neue App-Rollen anlegen (vorhandene bleiben, auch
 * mit Ablauf), Gruppenrollen und Zuordnungen löschen. Je übernommener Rolle ein Eintrag
 * `role.granted` mit `quelle: 'gruppe'` (für den Verlauf der Person), dazu `roles.migrated`.
 */
export async function rollenUebernehmen(
	who: Who
): Promise<{ ok: true; rollen: number; zuordnungen: number }> {
	const { neu, zuordnungen } = await db.transaction(async (tx) => {
		// nur ein Umstieg gleichzeitig
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext('rollen:umstieg'))`);
		const neu = await tx.execute<{ person_id: string; area_id: string; role: string }>(sql`
			insert into person_area_role (person_id, area_id, role, group_id, granted_by, granted_at)
			select distinct r.person_id, r.area_id, r.role, ${APP_GRANT}, ${who.personId}::uuid, now()
			from person_area_role r
			where r.group_id <> ${APP_GRANT}
			on conflict do nothing
			returning person_id, area_id, role`);
		await tx.delete(personAreaRoles).where(ne(personAreaRoles.groupId, APP_GRANT));
		const weg = await tx.delete(areaRoleMappings).returning({ id: areaRoleMappings.id });
		return { neu: [...neu], zuordnungen: weg.length };
	});
	for (const r of neu)
		await audit({
			category: 'security',
			action: 'role.granted',
			actorId: who.personId,
			areaId: r.area_id,
			entityType: 'person',
			entityId: r.person_id,
			details: { role: r.role, bis: null, quelle: 'gruppe' },
			ip: who.ip
		});
	await audit({
		category: 'security',
		action: 'roles.migrated',
		actorId: who.personId,
		details: { rollen: neu.length, zuordnungen },
		ip: who.ip
	});
	return { ok: true, rollen: neu.length, zuordnungen };
}
