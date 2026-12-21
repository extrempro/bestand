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
import { ne, sql } from 'drizzle-orm';
import { isAreaRole, type AreaRole } from '../roles.ts';
import { ipPrefix } from './net.ts';
import { db } from './db/index.ts';
import { APP_GRANT, areaRoleMappings, auditLog, personAreaRoles } from './db/schema.ts';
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
	/** Gruppenrollen ohne Zuordnung oder von gesperrten Personen: fallen weg */
	verworfen: number;
	zeilen: UmstiegZeile[];
}

/** Gruppenrollen, die übernommen werden: aktive Person, Zuordnung gibt es noch */
const UEBERNEHMBAR = sql`r.group_id <> ${APP_GRANT}
	and exists (select 1 from person p where p.id = r.person_id and p.status = 'active')
	and exists (select 1 from area_role_mapping m where m.group_id = r.group_id
		and m.area_id = r.area_id and m.role = r.role)`;

/** Gültige App-Rolle derselben Art (bleibt, wie sie ist) */
const GUELTIG_IN_APP = sql`exists (select 1 from person_area_role a where a.person_id = r.person_id
	and a.area_id = r.area_id and a.role = r.role and a.group_id = ${APP_GRANT}
	and (a.valid_until is null or a.valid_until > now()))`;

export async function umstiegVorschau(): Promise<UmstiegVorschau> {
	const [[z], [g], rows] = await Promise.all([
		db.select({ n: sql<number>`count(*)::int` }).from(areaRoleMappings),
		db.execute<{ n: number; p: number; weg: number }>(sql`
			select count(*) filter (where ${UEBERNEHMBAR})::int as n,
				count(distinct r.person_id) filter (where ${UEBERNEHMBAR})::int as p,
				count(*) filter (where not (${UEBERNEHMBAR}))::int as weg
			from person_area_role r where r.group_id <> ${APP_GRANT}`),
		db.execute<{ area_name: string; role: string; personen: number; schon_in_app: number }>(sql`
			select ar.name as area_name, r.role::text as role,
				count(distinct r.person_id)::int as personen,
				count(distinct r.person_id) filter (where ${GUELTIG_IN_APP})::int as schon_in_app
			from person_area_role r join area ar on ar.id = r.area_id
			where ${UEBERNEHMBAR}
			group by ar.name, r.role order by ar.name, r.role`)
	]);
	return {
		zuordnungen: z?.n ?? 0,
		gruppenrollen: g?.n ?? 0,
		personen: g?.p ?? 0,
		verworfen: g?.weg ?? 0,
		zeilen: rows
			.filter((r) => isAreaRole(r.role))
			.map((r) => ({
				areaName: r.area_name,
				role: r.role as AreaRole,
				personen: r.personen,
				schonInApp: r.schon_in_app
			}))
	};
}

/** Gibt es noch etwas umzustellen? (Kachel in der Verwaltung) */
export async function umstiegOffen(): Promise<boolean> {
	const v = await umstiegVorschau();
	return v.zuordnungen > 0 || v.gruppenrollen > 0 || v.verworfen > 0;
}

/**
 * Rollen übernehmen. Eine Transaktion samt Protokoll: neue App-Rollen anlegen (gültige
 * vorhandene bleiben, auch mit Ablauf; abgelaufene werden durch die Gruppenrolle ersetzt),
 * dann Gruppenrollen und Zuordnungen löschen. Nur aktive Personen und nur Rollen, zu denen
 * es die Zuordnung noch gibt (sonst wäre sie bei der nächsten Anmeldung weggefallen).
 * Protokoll: je Rolle `role.granted` (quelle gruppe, mit Gruppe), je Zuordnung
 * `role_mapping.deleted`, dazu `roles.migrated`. `null`, wenn nichts offen ist.
 */
export async function rollenUebernehmen(
	who: Who
): Promise<{ rollen: number; zuordnungen: number; verworfen: number } | null> {
	return db.transaction(async (tx) => {
		// nur ein Umstieg gleichzeitig; die Anmeldung nimmt dieselbe Sperre geteilt
		await tx.execute(sql`select pg_advisory_xact_lock(${UMSTIEG_SPERRE})`);
		const neu = [
			...(await tx.execute<{
				person_id: string;
				area_id: string;
				role: string;
				groups: string[];
			}>(sql`
			with q as (
				select r.person_id, r.area_id, r.role, array_agg(r.group_id order by r.group_id) as groups
				from person_area_role r where ${UEBERNEHMBAR}
				group by r.person_id, r.area_id, r.role
			), ins as (
				insert into person_area_role (person_id, area_id, role, group_id, granted_by, granted_at)
				select person_id, area_id, role, ${APP_GRANT}, ${who.personId}::uuid, now() from q
				on conflict (person_id, area_id, role, group_id) do update
					set valid_until = null, granted_by = excluded.granted_by, granted_at = excluded.granted_at
					where person_area_role.valid_until is not null and person_area_role.valid_until <= now()
				returning person_id, area_id, role
			)
			select ins.person_id, ins.area_id, ins.role::text as role, q.groups
			from ins join q using (person_id, area_id, role)`))
		];
		const [w] = await tx.execute<{ n: number }>(
			sql`select count(*)::int as n from person_area_role r
				where r.group_id <> ${APP_GRANT} and not (${UEBERNEHMBAR})`
		);
		await tx.delete(personAreaRoles).where(ne(personAreaRoles.groupId, APP_GRANT));
		const weg = await tx.delete(areaRoleMappings).returning();
		if (!neu.length && !weg.length && !(w?.n ?? 0)) return null;
		const ip = ipPrefix(who.ip);
		const zeilen = [
			...neu.map((r) => ({
				category: 'security',
				action: 'role.granted',
				actorId: who.personId,
				areaId: r.area_id,
				entityType: 'person',
				entityId: r.person_id,
				details: { role: r.role, bis: null, quelle: 'gruppe', gruppen: r.groups },
				ipPrefix: ip
			})),
			...weg.map((m) => ({
				category: 'security',
				action: 'role_mapping.deleted',
				actorId: who.personId,
				areaId: m.areaId,
				entityType: 'area_role_mapping',
				entityId: m.id,
				details: { groupId: m.groupId, role: m.role, quelle: 'umstieg' },
				ipPrefix: ip
			})),
			{
				category: 'security',
				action: 'roles.migrated',
				actorId: who.personId,
				areaId: null,
				entityType: null,
				entityId: null,
				details: { rollen: neu.length, zuordnungen: weg.length, verworfen: w?.n ?? 0 },
				ipPrefix: ip
			}
		];
		// in Blöcken, damit große Umstiege nicht an der Parametergrenze scheitern
		for (let i = 0; i < zeilen.length; i += 500)
			await tx
				.insert(auditLog)
				.values(zeilen.slice(i, i + 500) as (typeof auditLog.$inferInsert)[]);
		return { rollen: neu.length, zuordnungen: weg.length, verworfen: w?.n ?? 0 };
	});
}

/** Schlüssel der Sperre für Umstieg und Anmeldung */
export const UMSTIEG_SPERRE = 7_061_000;
