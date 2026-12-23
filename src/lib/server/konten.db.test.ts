/** Konten löschen (0.67.0) mit echter Datenbank: Fristen, Platzhalter, Abgleich mit Entra, Rechte. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const id = (n: number) => `00000000-0000-4000-8000-0000000003${String(n).padStart(2, '0')}`;
const ADA = id(1);
const AREA = id(90);
const GRUPPE = id(91);

describe.skipIf(!url)('Konten löschen', () => {
	let K: typeof import('./konten.ts');
	let R: typeof import('./personen.ts');
	let P: typeof import('./protokoll.ts');
	let dbm: typeof import('./db/index.ts');
	const rows = async <T>(q: ReturnType<typeof sql>) => (await dbm.db.execute(q)) as unknown as T[];
	const da = async (p: string) =>
		(await rows(sql`select 1 from person where id = ${p}`)).length === 1;
	const ada = { personId: ADA, ip: '192.0.2.1' };

	/** Person anlegen; Zeiten als Abstand zu jetzt, z. B. „7 months“ */
	async function person(
		n: number,
		o: {
			art?: 'entra' | 'gast' | 'local';
			gesperrtVor?: string;
			fehltVor?: string;
			zugangVor?: string;
		} = {}
	) {
		const art = o.art ?? 'entra';
		const vor = (v?: string) => (v ? sql`now() - ${v}::interval` : sql`null`);
		await dbm.db.execute(sql`insert into person
			(id, entra_oid, email, display_name, auth_source, status, disabled_at, entra_missing_since, access_until)
			values (${id(n)}, ${art === 'entra' ? id(n) : null}, ${`p${n}@example.com`}, ${`Person ${n}`}, ${art},
			${o.gesperrtVor ? 'disabled' : 'active'}, ${vor(o.gesperrtVor)}, ${vor(o.fehltVor)}, ${vor(o.zugangVor)})`);
		return id(n);
	}

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('konten');
		K = await import('./konten.ts');
		R = await import('./personen.ts');
		P = await import('./protokoll.ts');
		dbm = await import('./db/index.ts');
		await dbm.db.execute(
			sql`insert into area (id, slug, name) values (${AREA}, 'bereich-a', 'Bereich A')`
		);
	});
	beforeEach(async () => {
		await dbm.db.execute(sql`delete from audit_log`);
		await dbm.db.execute(sql`delete from area_role_mapping`);
		await dbm.db.execute(sql`delete from person`);
		await dbm.db
			.execute(sql`insert into person (id, entra_oid, email, display_name, auth_source, system_admin)
			values (${ADA}, ${ADA}, 'ada@example.com', 'Ada Admin', 'entra', true)`);
	});
	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Fristen: Gäste 30 Tage, gesperrte und in Entra fehlende 6 Monate; sonst bleibt alles', async () => {
		const weg = [
			await person(10, { art: 'gast', zugangVor: '31 days' }),
			await person(11, { gesperrtVor: '7 months' }),
			await person(12, { fehltVor: '7 months' })
		];
		const bleibt = [
			ADA,
			await person(20, { art: 'gast', zugangVor: '29 days' }),
			await person(21, { gesperrtVor: '5 months' }),
			await person(22, { fehltVor: '5 months' }),
			await person(23),
			await person(24, { art: 'local', gesperrtVor: '2 years' })
		];
		expect(await K.faelligeKontenLoeschen(true)).toBe(3);
		for (const p of weg) expect(await da(p), p).toBe(false);
		for (const p of bleibt) expect(await da(p), p).toBe(true);
		const log = await rows<{ grund: string; actor_id: string | null; entity_id: string }>(
			sql`select details->>'grund' as grund, actor_id, entity_id from audit_log where action = 'person.deleted' order by 1`
		);
		expect(log.map((l) => l.grund)).toEqual(['entra', 'gast', 'gesperrt']);
		expect(new Set(log.map((l) => l.entity_id))).toEqual(new Set([R.GELOESCHT_ID]));
		// zweiter Lauf: nichts mehr, auch nicht der Platzhalter
		await dbm.db.execute(
			sql`update person set disabled_at = now() - interval '9 years' where id = ${R.GELOESCHT_ID}`
		);
		expect(await K.faelligeKontenLoeschen(true)).toBe(0);
		expect(await da(R.GELOESCHT_ID)).toBe(true);
	});

	it('ohne gelungenen Abgleich löscht niemand wegen Entra', async () => {
		const p = await person(12, { fehltVor: '7 months' });
		expect(await K.faelligeKontenLoeschen(false)).toBe(0);
		expect(await da(p)).toBe(true);
	});

	it('Sperre bleibt, solange Rollen aus Entra-Gruppen kommen', async () => {
		await dbm.db.execute(
			sql`insert into area_role_mapping (group_id, area_id, role) values (${GRUPPE}, ${AREA}, 'lesen')`
		);
		const p = await person(11, { gesperrtVor: '7 months' });
		// fehlt erst kurz: in Entra noch wiederherstellbar, die Sperre bleibt nötig
		const kurz = await person(12, { gesperrtVor: '7 months', fehltVor: '1 day' });
		const lange = await person(14, { gesperrtVor: '1 day', fehltVor: '32 days' });
		const gast = await person(13, { art: 'gast', gesperrtVor: '7 months', zugangVor: '1 day' });
		expect(await K.kontoStand(p)).toMatchObject({
			loeschbar: false,
			sperreNoetig: true,
			loeschungAb: null
		});
		expect((await K.kontoLoeschen(ada, p)).ok).toBe(false);
		expect((await K.kontoLoeschen(ada, kurz)).ok).toBe(false);
		expect(await K.faelligeKontenLoeschen(false)).toBe(1);
		expect(await K.faelligeKontenLoeschen(true)).toBe(0);
		expect([await da(p), await da(kurz), await da(gast)]).toEqual([true, true, false]);
		expect((await K.kontoLoeschen(ada, lange)).ok).toBe(true);
	});

	it('gesperrte Gäste bleiben bis zur Frist der Sperre (keine neue Einladung daran vorbei)', async () => {
		const g = await person(10, { art: 'gast', gesperrtVor: '2 months', zugangVor: '60 days' });
		expect(await K.faelligeKontenLoeschen(true)).toBe(0);
		expect(await da(g)).toBe(true);
	});

	it('gleichzeitig: gekreuzte Einträge ohne Verklemmung, jede Person genau einmal', async () => {
		const paare = [10, 11, 12, 13, 14, 15];
		for (const n of paare) await person(n, { gesperrtVor: '1 day' });
		for (const x of paare)
			for (const y of paare)
				await dbm.db
					.execute(sql`insert into audit_log (category, action, actor_id, entity_type, entity_id)
					select 'security', 'role.granted', ${id(x)}, 'person', ${id(y)} from generate_series(1, 50)`);
		const r = await Promise.all(
			[...paare, ...paare].map((n) => K.kontoLoeschen(ada, id(n)).then((e) => e.ok))
		);
		expect(r.filter(Boolean)).toHaveLength(paare.length);
	});

	it('Platzhalter in Verlauf, Protokoll und Rückmeldungen; nichts bleibt verknüpfbar', async () => {
		const a = await person(11, { gesperrtVor: '1 day' });
		const b = await person(12, { gesperrtVor: '1 day' });
		const CT = id(80);
		const CAR = id(81);
		await dbm.db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${AREA}, 'Wagen', 2)`
		);
		await dbm.db.execute(
			sql`insert into carrier (id, area_id, code, search_key, carrier_type_id) values (${CAR}, ${AREA}, 'WG-0001', 'WG1', ${CT})`
		);
		for (const p of [a, b]) {
			await dbm.db.execute(
				sql`insert into carrier_movement (area_id, carrier_id, person_id) values (${AREA}, ${CAR}, ${p})`
			);
			await dbm.db.execute(
				sql`insert into audit_log (category, action, actor_id) values ('admin', 'item.created', ${p})`
			);
			await dbm.db.execute(
				sql`insert into audit_log (category, action, actor_id, entity_type, entity_id) values ('security', 'role.granted', ${ADA}, 'person', ${p})`
			);
			await dbm.db.execute(
				sql`insert into watchlist (area_id, owner_id, name, shared) values (${AREA}, ${p}, 'Liste', true)`
			);
		}
		await dbm.db.execute(
			sql`insert into audit_log (category, action, details) values ('security', 'login.guest.failed', '{"mail":"P11@example.com","x":1}'), ('security', 'login.guest.failed', '{"mail":"andere@example.com"}')`
		);
		await dbm.db.execute(
			sql`insert into mail_outbox (kind, to_address, subject, body) values ('x', 'p11@example.com', 'x', 'x'), ('x', 'andere@example.com', 'x', 'x')`
		);
		await dbm.db.execute(
			sql`insert into app_setting (key, value, updated_by) values ('konten-test', '1', ${a})`
		);
		await dbm.db.execute(
			sql`insert into notification (person_id, kind, label, link) values (${ADA}, 'rolle_verwaltung', 'x', ${`/verwaltung/personen/${a}`})`
		);
		// nur Fremdschlüssel, die jemand vergisst, würden hier auffallen: jede Spalte mit uuid
		expect((await K.kontoLoeschen(ada, a)).ok).toBe(true);
		expect((await K.kontoLoeschen(ada, b)).ok).toBe(true);

		// die Kennung kommt in keiner Tabelle mehr vor
		const tabellen = await rows<{ t: string }>(
			sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`
		);
		expect(tabellen.length).toBeGreaterThan(30);
		for (const { t } of tabellen)
			for (const gesucht of [a, b, 'p11@example.com']) {
				const [r] = await rows<{ n: number }>(
					sql`select count(*)::int as n from ${sql.identifier(t)} x where lower(x::text) like ${`%${gesucht}%`}`
				);
				expect(r.n, `${t}: ${gesucht}`).toBe(0);
			}
		// Einträge bleiben, beide Personen heißen gleich
		const mv = await rows<{ name: string }>(
			sql`select p.display_name as name from carrier_movement m join person p on p.id = m.person_id`
		);
		expect(mv.map((m) => m.name)).toEqual(['Gelöschte Person', 'Gelöschte Person']);
		const { zeilen } = await P.protokoll({
			art: null,
			zeitraum: 'alle',
			bereich: null,
			q: 'Gelöschte Person',
			vor: null
		});
		expect(zeilen.filter((z) => z.wer === 'Gelöschte Person' && z.werId === null)).toHaveLength(2);
		expect(
			zeilen.filter(
				(z) => z.action === 'role.granted' && z.ziel === 'Gelöschte Person' && !z.zielId
			)
		).toHaveLength(2);
		const andere = await rows<{ n: number }>(
			sql`select count(*)::int as n from audit_log where details->>'mail' = 'andere@example.com'`
		);
		expect(andere[0].n).toBe(1);
		await dbm.db.execute(sql`delete from carrier_movement`);
		await dbm.db.execute(sql`delete from carrier`);
		await dbm.db.execute(sql`delete from mail_outbox`);
	});

	it('von Hand: nur beendete Zugänge, nie sich selbst, Notfallzugang oder Platzhalter', async () => {
		const aktiv = await person(10);
		const gast = await person(11, { art: 'gast', zugangVor: '-10 days' });
		const notfall = await person(12, { art: 'local', gesperrtVor: '1 day' });
		const alt = await person(13, { art: 'gast', zugangVor: '1 day' });
		const fehlt = await person(14, { fehltVor: '5 months' });
		for (const p of [fehlt, aktiv, gast, notfall, ADA, R.GELOESCHT_ID, id(77), 'kein-uuid'])
			expect((await K.kontoLoeschen(ada, p)).ok, p).toBe(false);
		expect(await da(aktiv)).toBe(true);
		expect((await K.kontoLoeschen(ada, alt)).ok).toBe(true);
		const [log] = await rows<{ actor_id: string; ip_prefix: string }>(
			sql`select actor_id, ip_prefix from audit_log where action = 'person.deleted'`
		);
		expect(log.actor_id).toBe(ADA);
		expect(log.ip_prefix).toContain('192.0.2.0');
	});

	it('Platzhalter: in keiner Liste, keine Seite, nicht entsperrbar', async () => {
		await person(13, { art: 'gast', zugangVor: '1 day' });
		await K.kontoLoeschen(ada, id(13));
		expect((await R.listPersonen({})).personen.map((p) => p.id)).toEqual([ADA]);
		expect((await R.listPersonen({ q: 'Gelöschte' })).gesamt).toBe(0);
		expect(await R.personDetail(R.GELOESCHT_ID)).toBeNull();
		expect((await R.sperren(ada, R.GELOESCHT_ID, false)).ok).toBe(false);
		expect(
			(
				await R.rolleGeben(ada, {
					areaId: AREA,
					role: 'verwaltung',
					personId: R.GELOESCHT_ID,
					bis: ''
				})
			).ok
		).toBe(false);
	});

	it('Sperren setzt den Beginn der Frist, erneutes Sperren nicht, Entsperren löscht ihn', async () => {
		const p = await person(10);
		await R.sperren(ada, p, true);
		await dbm.db.execute(
			sql`update person set disabled_at = now() - interval '3 months' where id = ${p}`
		);
		await R.sperren(ada, p, true);
		const stand = await K.kontoStand(p);
		const tage = (stand!.loeschungAb!.getTime() - Date.now()) / 86_400_000;
		expect(tage).toBeGreaterThan(80);
		expect(tage).toBeLessThan(100);
		await R.sperren(ada, p, false);
		expect(await K.kontoStand(p)).toEqual({
			loeschbar: false,
			sperreNoetig: false,
			fehltInEntra: false,
			loeschungAb: null
		});
	});

	it('Abgleich mit Entra: merkt sich den ersten Tag, nimmt zurück, Fehler ändern nichts', async () => {
		const p = await person(10);
		await person(11, { art: 'gast', zugangVor: '1 day' });
		const gefragt: string[][] = [];
		const suche = (fehlen: string[]) => async (oids: string[]) => {
			gefragt.push(oids);
			return new Set(fehlen);
		};
		expect(await K.entraAbgleich(suche([p]))).toEqual({ geprueft: 2, fehlen: 1 });
		expect(gefragt[0].sort()).toEqual([ADA, p].sort());
		await dbm.db.execute(
			sql`update person set entra_missing_since = now() - interval '2 months' where id = ${p}`
		);
		await K.entraAbgleich(suche([p]));
		const [r] = await rows<{ alt: boolean }>(
			sql`select entra_missing_since < now() - interval '1 month' as alt from person where id = ${p}`
		);
		expect(r.alt).toBe(true);
		// Fehler und „niemand gefunden“: nichts ändert sich
		await expect(
			K.entraAbgleich(async () => {
				throw new Error('503');
			})
		).rejects.toThrow();
		await expect(K.entraAbgleich(suche([p, ADA]))).rejects.toThrow();
		expect((await K.kontoStand(ADA))!.fehltInEntra).toBe(false);
		expect(await K.entraAbgleich(async () => null)).toBeNull();
		expect((await K.kontoStand(p))!.fehltInEntra).toBe(true);
		await K.entraAbgleich(suche([]));
		// meldet sich während des Abgleichs an: gilt nicht als fehlend
		await K.entraAbgleich(async () => {
			await dbm.db.execute(
				sql`update person set last_login_at = now() + interval '1 second' where id = ${p}`
			);
			return new Set([p]);
		});
		expect((await K.kontoStand(p))!.fehltInEntra).toBe(false);
		const [n] = await rows<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'person.entra_missing'`
		);
		expect(n.n).toBe(1);
	});
});
