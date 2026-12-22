/** Stand der Verwaltung (0.63.0) mit echter Datenbank. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

describe.skipIf(!url)('Stand der Verwaltung', () => {
	let V: typeof import('./verwaltung-stand.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('verwaltungstand');
		V = await import('./verwaltung-stand.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(sql`insert into area (id, slug, name) values
			('00000000-0000-4000-8000-0000000004a1', 'bereich-a', 'Bereich A'),
			('00000000-0000-4000-8000-0000000004a2', 'bereich-b', 'Bereich B')`);
		await db.execute(sql`insert into person (id, email, display_name, auth_source, system_admin) values
			('00000000-0000-4000-8000-0000000004b1', 'ada@example.com', 'Ada Admin', 'entra', true),
			('00000000-0000-4000-8000-0000000004b2', 'ina@example.com', 'Ina Beispiel', 'entra', false),
			('00000000-0000-4000-8000-0000000004b3', 'uwe@example.com', 'Uwe Beispiel', 'entra', false)`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at, valid_until) values
			('00000000-0000-4000-8000-0000000004b2', '00000000-0000-4000-8000-0000000004a1', 'verwaltung', 'app', now(), null),
			('00000000-0000-4000-8000-0000000004b3', '00000000-0000-4000-8000-0000000004a2', 'verwaltung', 'app', now(), now() - interval '1 day')`);
		for (let i = 0; i < 3; i++)
			await db.execute(
				sql`insert into import_run (finished_at, reason) values (now(), 'Antwort 401.')`
			);
		await db.execute(
			sql`insert into feedback (kind, text, app_version) values ('idee', 'Eine Idee', '0.63.0')`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Terminplan ohne Feldzuordnung oder ohne Adresse: kein Fehler (0.66.3)', async () => {
		let s = await V.verwaltungStand();
		expect(s.terminplan).toMatchObject({ einrichtung: 'zuordnung', fehlerInFolge: 0 });
		expect(s.zuTun.map((z) => z.ziel)).not.toContain('terminplan');
		const { db } = dbm;
		await db.execute(sql`insert into app_setting (key, value) values ('betrieb.worker',
			jsonb_build_object('gestartet', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
				'herzschlag', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
				'aktiv', '{"terminplan": false}'::jsonb))`);
		s = await V.verwaltungStand();
		expect(s.terminplan.einrichtung).toBe('aus');
		await db.execute(sql`delete from app_setting where key = 'betrieb.worker'`);
		// mit Zuordnung zählen die Fehlschläge wieder
		await db.execute(
			sql`insert into app_setting (key, value) values ('terminplan.mapping', '{"projectsPath": "x"}')`
		);
	});

	it('zählt und meldet: Bereich ohne gültige Verwaltung, Abrufe in Folge, Rückmeldungen', async () => {
		const s = await V.verwaltungStand();
		expect(s.personen).toMatchObject({ gesamt: 3, ohneRolle: 1, gaeste: 0 });
		expect(s.bereiche).toEqual({
			aktiv: 2,
			namen: ['Bereich A', 'Bereich B'],
			ohneVerwaltung: ['Bereich B']
		});
		expect(s.terminplan.fehlerInFolge).toBe(3);
		expect(s.rueckmeldungen.offen).toBe(1);
		// ohne Worker (Testdatenbank) meldet auch der Betrieb (seit 0.65.0)
		expect(s.zuTun.map((z) => z.ziel)).toEqual([
			'bereiche',
			'terminplan',
			'betrieb',
			'rueckmeldungen'
		]);
		expect(s.betrieb).toEqual({ ok: false, probleme: ['Worker'], version: null });
		// Übersicht ohne Personennamen
		expect(JSON.stringify(s)).not.toContain('Ina Beispiel');
	});
});
