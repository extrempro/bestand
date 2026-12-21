/** Umstieg von Gruppen (0.61.0) mit echter Datenbank. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const P = {
	ada: '00000000-0000-4000-8000-0000000002a1',
	ina: '00000000-0000-4000-8000-0000000002a2',
	max: '00000000-0000-4000-8000-0000000002a3',
	kai: '00000000-0000-4000-8000-0000000002a4',
	weg: '00000000-0000-4000-8000-0000000002a5'
};
const G3 = 'aaaaaaaa-0000-4000-8000-000000000003';
const G1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const G2 = 'aaaaaaaa-0000-4000-8000-000000000002';

describe.skipIf(!url)('Umstieg von Gruppen', () => {
	let U: typeof import('./umstieg.ts');
	let A: typeof import('./auth/access.ts');
	let dbm: typeof import('./db/index.ts');
	let areaA: string;
	let areaB: string;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('umstieg');
		U = await import('./umstieg.ts');
		A = await import('./auth/access.ts');
		dbm = await import('./db/index.ts');
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin) values
			(${P.ada}, 'ada@example.com', 'Ada Admin', 'entra', true),
			(${P.ina}, 'ina@example.com', 'Ina Beispiel', 'entra', false),
			(${P.max}, 'max@example.com', 'Max Muster', 'entra', false),
			(${P.kai}, 'kai@example.com', 'Kai Beispiel', 'entra', false)`);
		await dbm.db.execute(sql`insert into person (id, email, display_name, auth_source, status)
			values (${P.weg}, 'weg@example.com', 'Weg Beispiel', 'entra', 'disabled')`);
		const [a] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich A', 'bereich-a') returning id`
		);
		const [b] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich B', 'bereich-b') returning id`
		);
		areaA = a.id;
		areaB = b.id;
		await dbm.db.execute(sql`insert into area_role_mapping (group_id, area_id, role) values
			(${G1}, ${areaA}, 'lesen'), (${G2}, ${areaA}, 'lesen'), (${G2}, ${areaB}, 'verwaltung')`);
		// Ina: lesen in A aus zwei Gruppen; Max: Bereichsverwaltung in B aus G2 und lesen in A schon
		// befristet in der App
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.ina}, ${areaA}, 'lesen', ${G1}), (${P.ina}, ${areaA}, 'lesen', ${G2}),
			(${P.max}, ${areaB}, 'verwaltung', ${G2}), (${P.max}, ${areaA}, 'lesen', ${G2}),
			(${P.ina}, ${areaA}, 'bearbeiten', ${G3}), (${P.weg}, ${areaA}, 'lesen', ${G1}),
			(${P.kai}, ${areaA}, 'lesen', ${G1})`);
		// Kai hat dieselbe Rolle schon abgelaufen in der App: die Gruppenrolle ersetzt sie
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at, valid_until)
			values (${P.kai}, ${areaA}, 'lesen', 'app', now() - interval '20 days', now() - interval '1 day')`);
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at, valid_until)
			values (${P.max}, ${areaA}, 'lesen', 'app', now(), now() + interval '10 days')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Vorschau: Personen je Bereich und Rolle, davon schon in der App', async () => {
		const v = await U.umstiegVorschau();
		// übernehmbar: Ina lesen (2 Zeilen), Max verwaltung B, Max lesen A, Kai lesen A;
		// verworfen: Ina bearbeiten (ohne Zuordnung), Weg (gesperrt)
		expect(v).toMatchObject({ zuordnungen: 3, gruppenrollen: 5, personen: 3, verworfen: 2 });
		expect(v.zeilen).toEqual([
			{ areaName: 'Bereich A', role: 'lesen', personen: 3, schonInApp: 1 },
			{ areaName: 'Bereich B', role: 'verwaltung', personen: 1, schonInApp: 0 }
		]);
		expect(await U.umstiegOffen()).toBe(true);
	});

	it('Übernehmen: gleiche Rechte, alles aus der App, Zuordnungen weg, Protokoll', async () => {
		const vorher = {
			ina: [...((await A.loadPrincipal(P.ina, false)).roles.get(areaA) ?? [])],
			max: [...((await A.loadPrincipal(P.max, false)).roles.get(areaB) ?? [])]
		};
		const r = await U.rollenUebernehmen({ personId: P.ada, ip: '192.0.2.1' });
		expect(r).toEqual({ rollen: 3, zuordnungen: 3, verworfen: 2 });
		// Ina ohne die Rolle ohne Zuordnung, Weg ohne Rolle, Kai jetzt unbefristet
		expect(vorher.ina).toEqual(expect.arrayContaining(['lesen']));
		vorher.ina = vorher.ina.filter((x) => x !== 'bearbeiten');
		const [kai] = await dbm.db.execute<{ v: boolean }>(
			sql`select valid_until is not null as v from person_area_role where person_id = ${P.kai}`
		);
		expect(kai.v).toBe(false);
		const [weg] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from person_area_role where person_id = ${P.weg}`
		);
		expect(weg.n).toBe(0);
		expect([...((await A.loadPrincipal(P.ina, false)).roles.get(areaA) ?? [])]).toEqual(vorher.ina);
		expect([...((await A.loadPrincipal(P.max, false)).roles.get(areaB) ?? [])]).toEqual(vorher.max);
		const rows = await dbm.db.execute<{ group_id: string; granted_by: string | null; v: boolean }>(
			sql`select group_id, granted_by, valid_until is not null as v from person_area_role
				order by person_id, area_id, role`
		);
		expect(rows.every((x) => x.group_id === 'app')).toBe(true);
		// Max' befristete Rolle in A bleibt, wie sie war
		const [m] = await dbm.db.execute<{ v: boolean; granted_by: string | null }>(
			sql`select valid_until is not null as v, granted_by from person_area_role
				where person_id = ${P.max} and area_id = ${areaA}`
		);
		expect(m).toEqual({ v: true, granted_by: null });
		const [z] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from area_role_mapping`
		);
		expect(z.n).toBe(0);
		const log = await dbm.db.execute<{ action: string; n: number }>(
			sql`select action, count(*)::int as n from audit_log group by action order by action`
		);
		expect(log).toEqual([
			{ action: 'role.granted', n: 3 },
			{ action: 'role_mapping.deleted', n: 3 },
			{ action: 'roles.migrated', n: 1 }
		]);
		const [g] = await dbm.db.execute<{ d: { gruppen: string[] } }>(
			sql`select details as d from audit_log where action = 'role.granted' and entity_id = ${P.ina}`
		);
		expect(g.d.gruppen).toEqual([G1, G2]);
		expect(await U.umstiegOffen()).toBe(false);
		// zweites Mal: nichts zu tun
		expect(await U.rollenUebernehmen({ personId: P.ada, ip: '192.0.2.1' })).toBeNull();
		const [n] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'roles.migrated'`
		);
		expect(n.n).toBe(1);
	});
});
