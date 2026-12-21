/** Rollen in der App (0.60.0) mit echter Datenbank: geben, entziehen, Sicherungen, Ablauf, RLS. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const P = {
	ina: '00000000-0000-4000-8000-0000000001a1',
	max: '00000000-0000-4000-8000-0000000001a2',
	ada: '00000000-0000-4000-8000-0000000001a3',
	tom: '00000000-0000-4000-8000-0000000001a4',
	weg: '00000000-0000-4000-8000-0000000001a5'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const morgen = () =>
	new Date(Date.now() + 2 * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

describe.skipIf(!url)('Rollen in der App', () => {
	let R: typeof import('./personen.ts');
	let A: typeof import('./auth/access.ts');
	let dbm: typeof import('./db/index.ts');
	let areaA: string;
	let areaB: string;
	const rollen = async (personId: string, areaId: string) =>
		[...((await A.loadPrincipal(personId, false)).roles.get(areaId) ?? [])].sort();
	const rlsRollen = async (personId: string, areaId: string) =>
		(
			await dbm.scoped(personId, (tx) =>
				tx.execute<{ r: string }>(sql`select unnest(bestand_area_roles(${areaId}::uuid)) as r`)
			)
		)
			.map((x) => x.r)
			.sort();

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('personen');
		R = await import('./personen.ts');
		A = await import('./auth/access.ts');
		dbm = await import('./db/index.ts');
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin, status, last_login_at) values
			(${P.ina}, 'ina@example.com', 'Ina Beispiel', 'entra', false, 'active', now()),
			(${P.max}, 'max@example.com', 'Max Muster', 'entra', false, 'active', now()),
			(${P.ada}, 'ada@example.com', 'Ada Admin', 'entra', true, 'active', now()),
			(${P.tom}, 'tom@example.com', 'Tom Test', 'entra', false, 'active', null),
			(${P.weg}, 'weg@example.com', 'Weg Beispiel', 'entra', false, 'disabled', now())`);
		const [a] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich A', 'bereich-a') returning id`
		);
		const [b] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich B', 'bereich-b') returning id`
		);
		areaA = a.id;
		areaB = b.id;
		// Ina ist Bereichsverwaltung in A (in der App)
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at)
			values (${P.ina}, ${areaA}, 'verwaltung', 'app', now())`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Rolle geben: gilt sofort (Anmeldung und RLS), Protokoll, Ablaufdatum geprüft', async () => {
		expect(await rollen(P.max, areaA)).toEqual([]);
		const r = await R.rolleGeben(who(P.ina), {
			areaId: areaA,
			role: 'bearbeiten',
			personId: P.max,
			bis: ''
		});
		expect(r).toEqual({ ok: true, personId: P.max });
		expect(await rollen(P.max, areaA)).toEqual(['bearbeiten']);
		expect(await rlsRollen(P.max, areaA)).toEqual(['bearbeiten']);
		const [log] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'role.granted' and entity_id = ${P.max}`
		);
		expect(log.n).toBe(1);
		for (const bis of ['2020-01-01', '31.12.2030', '2030-02-30', '2999-01-01'])
			expect(
				(await R.rolleGeben(who(P.ina), { areaId: areaA, role: 'lesen', personId: P.max, bis })).ok,
				bis
			).toBe(false);
		expect(
			(await R.rolleGeben(who(P.ina), { areaId: areaA, role: 'chef', personId: P.max, bis: '' })).ok
		).toBe(false);
		// gesperrte Person bekommt keine Rolle
		expect(
			(await R.rolleGeben(who(P.ina), { areaId: areaA, role: 'lesen', personId: P.weg, bis: '' }))
				.ok
		).toBe(false);
	});

	it('Ablauf: nach dem Datum gilt die Rolle nicht mehr; der Worker räumt auf', async () => {
		expect(
			(
				await R.rolleGeben(who(P.ina), {
					areaId: areaA,
					role: 'transport',
					personId: P.max,
					bis: morgen()
				})
			).ok
		).toBe(true);
		expect(await rollen(P.max, areaA)).toEqual(['bearbeiten', 'transport']);
		await dbm.db.execute(
			sql`update person_area_role set valid_until = now() - interval '1 minute' where person_id = ${P.max} and role = 'transport'`
		);
		expect(await rollen(P.max, areaA)).toEqual(['bearbeiten']);
		expect(await rlsRollen(P.max, areaA)).toEqual(['bearbeiten']);
		expect(await R.abgelaufeneRollenEntfernen()).toBe(1);
		const [log] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'role.expired' and entity_id = ${P.max}`
		);
		expect(log.n).toBe(1);
		expect(R.ablaufAus('')).toBeNull();
		// Ende des Tages in Berlin
		const ende = R.ablaufAus(morgen()) as Date;
		expect(ende.toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin' })).toBe('23:59:59');
	});

	it('Bereichsverwaltung vergeben: System-Admins bekommen einen Hinweis ohne Namen', async () => {
		expect(
			(
				await R.rolleGeben(who(P.ina), {
					areaId: areaA,
					role: 'verwaltung',
					personId: P.max,
					bis: ''
				})
			).ok
		).toBe(true);
		const h = await dbm.db.execute<{ label: string; link: string }>(
			sql`select label, link from notification where person_id = ${P.ada}`
		);
		expect(h.map((x) => x.label)).toEqual(['Neue Bereichsverwaltung in Bereich A']);
		expect(h[0].link).toBe(`/verwaltung/personen/${P.max}`);
	});

	it('Entziehen: nicht die eigene, nicht die letzte Bereichsverwaltung, nicht aus Gruppen', async () => {
		// eigene
		expect(
			await R.rolleEntziehen(who(P.ina), { personId: P.ina, areaId: areaA, role: 'verwaltung' })
		).toMatchObject({ ok: false });
		// Max entzieht Ina: geht (Max bleibt)
		expect(
			(await R.rolleEntziehen(who(P.max), { personId: P.ina, areaId: areaA, role: 'verwaltung' }))
				.ok
		).toBe(true);
		// jetzt wäre Max die letzte: Ada (Admin) darf sie trotzdem nicht entziehen
		expect(
			await R.rolleEntziehen(who(P.ada), { personId: P.max, areaId: areaA, role: 'verwaltung' })
		).toMatchObject({
			ok: false,
			fehler: expect.stringContaining('letzte')
		});
		// Rolle aus einer Gruppe
		await dbm.db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id)
			values (${P.tom}, ${areaB}, 'lesen', 'aaaaaaaa-0000-0000-0000-000000000001')`);
		expect(
			await R.rolleEntziehen(who(P.ada), { personId: P.tom, areaId: areaB, role: 'lesen' })
		).toMatchObject({
			ok: false,
			fehler: expect.stringContaining('Gruppe')
		});
		const [log] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'role.revoked'`
		);
		expect(log.n).toBe(1);
	});

	it('Liste: Filter, Bereich, Zahlen; noch nicht angemeldet', async () => {
		const alle = await R.listPersonen({});
		expect(alle.gesamt).toBe(5);
		expect(alle.zahlen.admins).toBe(1);
		expect(alle.zahlen.gruppen).toBe(1);
		expect(alle.personen.find((p) => p.id === P.tom)?.vorgemerkt).toBe(true);
		const ohne = await R.listPersonen({ filter: 'ohne' });
		expect(ohne.personen.map((p) => p.name).sort()).toEqual(['Ina Beispiel', 'Weg Beispiel']);
		const a = await R.listPersonen({ nurBereich: areaA });
		expect(a.personen.map((p) => p.name)).toEqual(['Max Muster']);
		expect(a.personen[0].rollen.map((r) => r.role).sort()).toEqual(['bearbeiten', 'verwaltung']);
		expect(a.personen[0].rollen[0].grantedByName).toBe('Ina Beispiel');
		const q = await R.listPersonen({ q: 'tom@' });
		expect(q.personen.map((p) => p.id)).toEqual([P.tom]);
		// Platzhalter in der Suche zählen als Zeichen
		expect((await R.listPersonen({ q: '%' })).gesamt).toBe(0);
	});

	it('Suche ohne Microsoft: bekannte Personen, mit Hinweis „hat hier schon Rollen“; Bremse', async () => {
		const s = await R.suchePersonen(who(P.ina), 'Muster', areaA);
		expect(s.treffer).toEqual([
			expect.objectContaining({ personId: P.max, name: 'Max Muster', schonImBereich: true })
		]);
		expect((await R.suchePersonen(who(P.ina), 'ma', areaA)).treffer).toEqual([]);
		expect((await R.suchePersonen(who(P.ina), 'x"; drop', areaA)).treffer).toEqual([]);
		// gesperrte Personen nicht
		expect((await R.suchePersonen(who(P.ina), 'Weg Beispiel', null)).treffer).toEqual([]);
		for (let i = 0; i < 30; i++) await R.suchePersonen(who(P.tom), 'Muster', null);
		expect((await R.suchePersonen(who(P.tom), 'Muster', null)).fehler).toContain('Zu viele');
	});

	it('Sperren beendet Sitzungen und nimmt den Zugang; nicht sich selbst', async () => {
		await dbm.db.execute(sql`insert into session (id, person_id, auth_method, expires_at)
			values ('h1', ${P.max}, 'entra', now() + interval '1 day')`);
		const vorher = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from session where person_id = ${P.max}`
		);
		expect(vorher[0].n).toBe(1);
		expect((await R.sperren(who(P.ada), P.ada, true)).ok).toBe(false);
		expect((await R.sperren(who(P.ada), P.max, true)).ok).toBe(true);
		const [s] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from session where person_id = ${P.max}`
		);
		expect(s.n).toBe(0);
		expect(await rlsRollen(P.max, areaA)).toEqual([]);
		expect((await R.sperren(who(P.ada), P.max, false)).ok).toBe(true);
		expect(await rlsRollen(P.max, areaA)).toEqual(['bearbeiten', 'verwaltung']);
		expect((await R.sitzungenBeenden(who(P.ada), P.max)).ok).toBe(true);
		const d = await R.personDetail(P.max);
		expect(d?.verlauf.map((v) => v.action)).toEqual(
			expect.arrayContaining([
				'person.disabled',
				'person.enabled',
				'sessions.ended',
				'role.granted'
			])
		);
		expect(await R.personDetail('kein-uuid')).toBeNull();
	});

	it('Darf vergeben: System-Admins überall, sonst nur die Bereichsverwaltung', async () => {
		const max = await A.loadPrincipal(P.max, false);
		expect(R.darfRollenVergeben(max, areaA)).toBe(true);
		expect(R.darfRollenVergeben(max, areaB)).toBe(false);
		expect(R.darfRollenVergeben(await A.loadPrincipal(P.ada, true), areaB)).toBe(true);
	});

	it('Nachprüfung: keine eigenen Rollen, befristet vergibt höchstens bis zum eigenen Ablauf, nur Microsoft-Konten', async () => {
		const lok = '00000000-0000-4000-8000-0000000001a6';
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin, status)
			values (${lok}, 'lok@example.com', 'Lok Beispiel', 'local', false, 'active')`);
		const bald = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('sv-SE', {
			timeZone: 'Europe/Berlin'
		});
		const spaeter = new Date(Date.now() + 40 * 86_400_000).toLocaleDateString('sv-SE', {
			timeZone: 'Europe/Berlin'
		});
		// Ada gibt Tom befristete Bereichsverwaltung in B
		expect(
			(
				await R.rolleGeben(who(P.ada), {
					areaId: areaB,
					role: 'verwaltung',
					personId: P.tom,
					bis: bald
				})
			).ok
		).toBe(true);
		// Tom hebt die eigene Befristung nicht auf
		expect(
			await R.rolleGeben(who(P.tom), {
				areaId: areaB,
				role: 'verwaltung',
				personId: P.tom,
				bis: ''
			})
		).toMatchObject({ ok: false, fehler: expect.stringContaining('System-Admin') });
		// … und gibt Ina keine längere oder unbefristete Bereichsverwaltung
		for (const bis of ['', spaeter])
			expect(
				await R.rolleGeben(who(P.tom), { areaId: areaB, role: 'verwaltung', personId: P.ina, bis })
			).toMatchObject({ ok: false, fehler: expect.stringContaining('Länger') });
		expect(
			(
				await R.rolleGeben(who(P.tom), {
					areaId: areaB,
					role: 'verwaltung',
					personId: P.ina,
					bis: bald
				})
			).ok
		).toBe(true);
		// andere Rollen darf sie unbefristet geben, aber nicht lokalen Konten
		expect(
			(await R.rolleGeben(who(P.tom), { areaId: areaB, role: 'lesen', personId: P.max, bis: '' }))
				.ok
		).toBe(true);
		expect(
			await R.rolleGeben(who(P.tom), { areaId: areaB, role: 'lesen', personId: lok, bis: '' })
		).toMatchObject({ ok: false });
		// System-Admins dürfen lokalen Konten Rollen geben; Verlängerung protokolliert den alten Wert
		expect(
			(
				await R.rolleGeben(who(P.ada), {
					areaId: areaB,
					role: 'verwaltung',
					personId: P.tom,
					bis: spaeter
				})
			).ok
		).toBe(true);
		const [l] = await dbm.db.execute<{ d: { bisVorher?: string } }>(
			sql`select details as d from audit_log where action = 'role.granted' and entity_id = ${P.tom}
				order by id desc limit 1`
		);
		expect(l.d.bisVorher).toBeTruthy();
	});

	it('Nachprüfung: letzte Verwaltung zählt Gruppenrolle derselben Person; gleichzeitiges Entziehen', async () => {
		// Max hat verwaltung in A aus der App; zusätzlich aus einer Gruppe → App-Rolle darf weg
		await dbm.db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id)
			values (${P.max}, ${areaA}, 'verwaltung', 'aaaaaaaa-0000-0000-0000-000000000002')`);
		expect(
			(await R.rolleEntziehen(who(P.ada), { personId: P.max, areaId: areaA, role: 'verwaltung' }))
				.ok
		).toBe(true);
		// In B sind Tom und Ina Bereichsverwaltung (App): beide entziehen sich gleichzeitig gegenseitig
		const [a, b] = await Promise.all([
			R.rolleEntziehen(who(P.tom), { personId: P.ina, areaId: areaB, role: 'verwaltung' }),
			R.rolleEntziehen(who(P.ina), { personId: P.tom, areaId: areaB, role: 'verwaltung' })
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
		const [n] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from person_area_role where area_id = ${areaB} and role = 'verwaltung'`
		);
		expect(n.n).toBe(1);
	});

	it('Nachprüfung: System-Admins und Notfallzugang sind hier nicht zu sperren', async () => {
		const zweit = '00000000-0000-4000-8000-0000000001a7';
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin, status)
			values (${zweit}, 'notfall@example.com', 'Notfall', 'local', true, 'active')`);
		expect(await R.sperren(who(P.ada), zweit, true)).toMatchObject({ ok: false });
		const [s] = await dbm.db.execute<{ status: string }>(
			sql`select status from person where id = ${zweit}`
		);
		expect(s.status).toBe('active');
	});
});
