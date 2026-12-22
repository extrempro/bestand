/** Betrieb (0.65.0) mit echter Datenbank: Läufe melden, Stand lesen. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

describe.skipIf(!url)('Betrieb', () => {
	let B: typeof import('./betrieb.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('betrieb');
		B = await import('./betrieb.ts');
		dbm = await import('./db/index.ts');
	});
	beforeEach(() => B._drosselungZuruecksetzen());
	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('ohne Meldungen: Worker fehlt', async () => {
		const s = await B.betriebStand();
		expect(s.ok).toBe(false);
		expect(s.worker.zustand).toBe('fehlt');
	});

	it('Start, Läufe, Fehler in Folge, Herzschlag ohne Ergebnis', async () => {
		await B.workerGestartet('0.65.0', {
			aufraeumen: true,
			notfall: false,
			terminplan: true,
			mail: true,
			bilder: true,
			push: false
		});
		const t0 = new Date();
		await B.laufMelden('terminplan', true, null, t0);
		B._drosselungZuruecksetzen();
		await B.laufMelden('terminplan', false, 'http_503 <x>', new Date(t0.getTime() + 1000));
		B._drosselungZuruecksetzen();
		await B.laufMelden('terminplan', false, 'http_503', new Date(t0.getTime() + 2000));
		B._drosselungZuruecksetzen();
		await B.laufMelden('terminplan', null, null, new Date(t0.getTime() + 3000));
		// ohne Feldzuordnung wartet der Terminplan (0.66.3)
		expect(
			(await B.betriebStand(new Date(t0.getTime() + 4000))).aufgaben.find(
				(a) => a.aufgabe === 'terminplan'
			)?.zustand
		).toBe('wartet');
		await dbm.db.execute(
			sql`insert into app_setting (key, value) values ('terminplan.mapping', '{"projectsPath": "x"}')`
		);
		const s = await B.betriebStand(new Date(t0.getTime() + 4000));
		const tp = s.aufgaben.find((a) => a.aufgabe === 'terminplan')!;
		expect(tp.lauf).toMatchObject({ ok: false, fehlerInFolge: 2, hinweis: 'http_503' });
		expect(tp.lauf?.letzterErfolg).toBe(t0.toISOString());
		expect(tp.zustand).toBe('warnung');
		expect(s.aufgaben.find((a) => a.aufgabe === 'notfall')?.zustand).toBe('aus');
		expect(s.worker.zustand).toBe('ok');
		expect(s.worker.stand?.version).toBe('0.65.0');
	});

	it('Drosselung: gleiches Ergebnis binnen einer Minute schreibt nicht', async () => {
		const t0 = new Date();
		await B.laufMelden('bilder', true, null, t0);
		await B.laufMelden('bilder', true, null, new Date(t0.getTime() + 10_000));
		let s = await B.betriebStand();
		expect(s.aufgaben.find((a) => a.aufgabe === 'bilder')?.lauf?.zuletzt).toBe(t0.toISOString());
		// geändertes Ergebnis schreibt sofort
		await B.laufMelden('bilder', false, 'Error', new Date(t0.getTime() + 20_000));
		s = await B.betriebStand();
		expect(s.aufgaben.find((a) => a.aufgabe === 'bilder')?.lauf?.ok).toBe(false);
	});

	it('Nachprüfung: Zeiten in der Zukunft, fehlendes „aktiv“, Starts gezählt', async () => {
		await dbm.db.execute(sql`
			update app_setting set value = jsonb_build_object('gestartet', '2026-12-01T00:00:00Z',
				'herzschlag', '9999-01-01T00:00:00Z', 'version', '0.65.0')
			where key = 'betrieb.worker'`);
		let s = await B.betriebStand();
		expect(s.worker.zustand).toBe('fehlt');
		await dbm.db.execute(sql`
			update app_setting set value = jsonb_build_object('gestartet', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
				'herzschlag', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'aktiv', '"kaputt"')
			where key = 'betrieb.worker'`);
		s = await B.betriebStand();
		expect(s.worker.stand?.aktiv).toMatchObject({
			aufraeumen: true,
			mail: true,
			bilder: true,
			notfall: false
		});
		// Starts innerhalb von 24 Stunden werden fortgeschrieben
		const t = new Date();
		const alle = {
			aufraeumen: true,
			notfall: true,
			terminplan: true,
			mail: true,
			bilder: true,
			push: true
		};
		for (let i = 0; i < 5; i++) await B.workerGestartet('0.65.0', alle, new Date(t.getTime() + i));
		s = await B.betriebStand(new Date(t.getTime() + 10));
		expect(s.worker.zustand).toBe('neustarts');
		// Zahl im Text wie „1“ ist keine Zeit
		await dbm.db.execute(sql`
			insert into app_setting (key, value) values ('betrieb.lauf.push', '{"zuletzt": "1", "ok": true}')
			on conflict (key) do update set value = excluded.value`);
		s = await B.betriebStand();
		expect(s.aufgaben.find((a) => a.aufgabe === 'push')?.lauf).toBeNull();
	});

	it('Stundenfenster: Läufe und Fehler gezählt', async () => {
		const t0 = new Date();
		for (let i = 0; i < 6; i++) {
			B._drosselungZuruecksetzen();
			await B.laufMelden('push', i % 2 === 0, 'Error', new Date(t0.getTime() + i * 1000));
		}
		const s = await B.betriebStand(new Date(t0.getTime() + 7000));
		expect(s.aufgaben.find((a) => a.aufgabe === 'push')?.lauf).toMatchObject({
			laeufe: 6,
			fehler: 3
		});
	});

	it('kaputt abgelegter Stand: kein Absturz', async () => {
		await dbm.db.execute(sql`
			insert into app_setting (key, value) values ('betrieb.lauf.mail', '{"zuletzt": "kaputt", "ok": "ja"}')
			on conflict (key) do update set value = excluded.value`);
		const s = await B.betriebStand();
		expect(s.aufgaben.find((a) => a.aufgabe === 'mail')?.lauf).toBeNull();
	});

	it('Notfallzugang: Zeiten aus dem Protokoll', async () => {
		await dbm.db.execute(
			sql`insert into audit_log (category, action) values ('security', 'login.local.failed')`
		);
		const n = await B.notfallStand();
		expect(n.eingerichtet).toBe(0);
		expect(n.zuletztGenutzt).toBeNull();
		expect(n.letzterFehlversuch).toBeInstanceOf(Date);
	});

	it('Zugang für die Überwachung erst ab 32 Zeichen', () => {
		const vorher = process.env.BETRIEB_TOKEN;
		process.env.BETRIEB_TOKEN = 'kurz';
		expect(B.betriebZugang()).toBeNull();
		process.env.BETRIEB_TOKEN = 'a'.repeat(40);
		expect(B.betriebZugang()).toBeNull();
		const t = '0123456789abcdef'.repeat(4);
		process.env.BETRIEB_TOKEN = ` ${t} `;
		expect(B.betriebZugang()).toBe(t);
		process.env.BETRIEB_TOKEN = vorher;
	});
});
