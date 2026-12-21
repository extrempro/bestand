/** Terminplan und Projekte mit echter Datenbank: Übernahme, Plausibilität, Rechte (RLS). */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Mapping } from '../../terminplan.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000e1';
const P = {
	verwaltung: '00000000-0000-4000-8000-0000000000f1',
	leser: '00000000-0000-4000-8000-0000000000f2',
	ohneRolle: '00000000-0000-4000-8000-0000000000f3'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const mapping: Mapping = {
	projects: 'items',
	projectKey: 'id',
	projectTitle: 'title',
	projectSubtitle: '',
	projectCategory: '',
	events: 'dates',
	eventKey: 'id',
	eventStart: 'start',
	eventEnd: '',
	eventLocation: 'place',
	eventKind: '',
	dateFormat: 'iso'
};
const termin = (id: string, tage: number) => ({
	id,
	start: new Date(Date.now() + tage * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z'),
	place: 'Ort A'
});

describe.skipIf(!url)('Terminplan', () => {
	let T: typeof import('./index.ts');
	let Pr: typeof import('./projekte.ts');
	let dbm: typeof import('../db/index.ts');
	let antwort: unknown;
	const fetcher = async () => antwort;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('terminplan');
		T = await import('./index.ts');
		Pr = await import('./projekte.ts');
		dbm = await import('../db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltung}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.leser}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.ohneRolle}, 'o@example.com', 'Otto Ohne', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltung}, ${A}, 'verwaltung', 'g1'),
				(${P.leser}, ${A}, 'lesen', 'g2')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('ohne Zuordnung kein Abruf; mit Zuordnung Übernahme', async () => {
		antwort = {
			items: [{ id: 'p1', title: 'Projekt 1', dates: [termin('t1', 3), termin('t2', -3)] }]
		};
		expect(await T.runImport({ url: 'https://example.com', token: null, fetcher })).toMatchObject({
			ok: false
		});
		await T.saveMapping(mapping, who(P.verwaltung));
		expect(await T.runDue()).toBe(true);
		antwort = {
			items: [
				{ id: 'p1', title: 'Projekt 1', dates: [termin('t1', 3), termin('t2', -3)] },
				{ id: 'p2', title: 'Projekt 2', dates: [termin('t3', 10)] }
			]
		};
		expect(await T.runImport({ url: 'https://example.com', token: null, fetcher })).toEqual({
			ok: true,
			reason: null
		});
		expect(await T.runDue()).toBe(false);
		const list = await Pr.listProjects(P.leser, {});
		expect(list.map((p) => p.title)).toEqual(['Projekt 1', 'Projekt 2']);
		// nächster Termin: der kommende, nicht der vergangene
		expect(list.every((p) => p.next !== null)).toBe(true);
		expect(new Date(list[0].next!).getTime()).toBeGreaterThan(Date.now());
		expect(await Pr.countProjects(P.leser)).toEqual({ laufend: 2, alle: 2 });
		expect(await Pr.countProjects(P.leser, 'Projekt 2')).toEqual({ laufend: 1, alle: 1 });
		expect(await Pr.countProjects(P.ohneRolle)).toEqual({ laufend: 0, alle: 0 });
	});

	it('nicht mehr geliefert: beendet; Termine ersetzt; weniger als die Hälfte: alter Stand bleibt', async () => {
		antwort = { items: [{ id: 'p1', title: 'Projekt 1 neu', dates: [termin('t1', 4)] }] };
		const r = await T.runImport({ url: 'https://example.com', token: null, fetcher });
		expect(r.ok).toBe(false); // 1 statt 3 Termine
		expect((await Pr.listProjects(P.leser, {})).map((p) => p.title)).toEqual([
			'Projekt 1',
			'Projekt 2'
		]);

		antwort = {
			items: [{ id: 'p1', title: 'Projekt 1 neu', dates: [termin('t1', 4), termin('t4', 5)] }]
		};
		expect((await T.runImport({ url: 'https://example.com', token: null, fetcher })).ok).toBe(true);
		expect((await Pr.listProjects(P.leser, {})).map((p) => p.title)).toEqual(['Projekt 1 neu']);
		const alle = await Pr.listProjects(P.leser, { ended: true });
		expect(alle.find((p) => p.title === 'Projekt 2')).toMatchObject({ ended: true });
		const p1 = alle.find((p) => p.title === 'Projekt 1 neu')!;
		const d = await Pr.getProject(P.leser, p1.id);
		expect(d!.upcoming.map((e) => e.location)).toEqual(['Ort A', 'Ort A']);
		expect(d!.past).toBe(0); // t2 nicht mehr geliefert
		const runs = await T.listRuns();
		expect(runs[1].reason).toMatch(/weniger als die Hälfte/);
	});

	it('Rechte: ohne Rolle nichts; Projekt von Hand nur Bereichsverwaltung; gelieferte nicht änderbar', async () => {
		expect(await Pr.listProjects(P.ohneRolle, {})).toEqual([]);
		await expect(
			Pr.createManualProject(who(P.leser), {
				title: 'Fremdes Vorhaben',
				subtitle: '',
				category: ''
			})
		).rejects.toThrow();
		const m = await Pr.createManualProject(who(P.verwaltung), {
			title: 'Vorhaben A',
			subtitle: '',
			category: ''
		});
		expect(m.ok).toBe(true);
		const imported = (await Pr.listProjects(P.leser, { q: 'neu' }))[0];
		const r = await Pr.updateManualProject(who(P.verwaltung), imported.id, {
			title: 'Gekapert',
			subtitle: '',
			category: '',
			ended: false
		});
		expect(r.ok).toBe(false);
		const { scoped } = dbm;
		await expect(
			scoped(P.verwaltung, (tx) => tx.execute(sql`update project set external_key = 'x'`))
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltung, (tx) =>
				tx.execute(
					sql`insert into project (source, external_key, title) values ('import', 'z', 'Z')`
				)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltung, (tx) => tx.execute(sql`delete from project`))
		).rejects.toThrow();
		await expect(
			scoped(P.leser, (tx) => tx.execute(sql`select * from app_setting`))
		).rejects.toThrow();
	});

	it('Zusammenführen: nur in ein geliefertes Projekt, danach nicht mehr in der Liste', async () => {
		const manual = (await Pr.listProjects(P.leser, { q: 'Vorhaben' }))[0];
		const other = await Pr.createManualProject(who(P.verwaltung), {
			title: 'Vorhaben B',
			subtitle: '',
			category: ''
		});
		expect(
			(await Pr.mergeProject(who(P.verwaltung), manual.id, (other as { id: string }).id)).ok
		).toBe(false);
		const { scoped } = dbm;
		await expect(
			scoped(P.verwaltung, (tx) =>
				tx.execute(
					sql`update project set merged_into_id = ${(other as { id: string }).id} where id = ${manual.id}`
				)
			)
		).rejects.toThrow();
		const target = (await Pr.mergeTargets(P.verwaltung, 'neu'))[0];
		expect((await Pr.mergeProject(who(P.leser), manual.id, target.id)).ok).toBe(false);
		expect((await Pr.mergeProject(who(P.verwaltung), manual.id, target.id)).ok).toBe(true);
		expect(await Pr.listProjects(P.leser, { q: 'Vorhaben A', ended: true })).toEqual([]);
		const d = await Pr.getProject(P.leser, manual.id);
		expect(d!.project.mergedIntoTitle).toBe('Projekt 1 neu');
		expect((await Pr.mergeProject(who(P.verwaltung), manual.id, target.id)).ok).toBe(false);
	});

	it('Suche ohne Platzhalter der Datenbank', async () => {
		expect(await Pr.listProjects(P.leser, { q: '%' })).toEqual([]);
		expect(await Pr.listProjects(P.leser, { q: '_' })).toEqual([]);
	});

	it('Nachprüfung: ungültiges Datum und fehlende Terminliste halten den Abruf nicht an', async () => {
		const runsBefore = (await T.listRuns(1))[0].id;
		const p1 = (await Pr.listProjects(P.leser, { q: 'neu' }))[0];
		const vorher = (await Pr.getProject(P.leser, p1.id))!.upcoming.length;
		antwort = {
			items: [
				{ id: 'p1', title: 'Projekt 1 neu' },
				{
					id: 'p2',
					title: 'Projekt 2',
					dates: [termin('t9', 2), { id: 'x', start: '0000-01-01T10:00Z' }]
				}
			]
		};
		const r = await T.runImport({ url: 'https://example.com', token: null, fetcher });
		expect(r.ok).toBe(true);
		const [run] = await T.listRuns(1);
		expect(run.id).toBeGreaterThan(runsBefore);
		expect(run.finishedAt).not.toBeNull();
		expect(run.skippedEvents).toBe(2);
		// Termine von p1 unverändert, obwohl die Liste fehlte
		expect((await Pr.getProject(P.leser, p1.id))!.upcoming).toHaveLength(vorher);
	});

	it('Nachprüfung: Übernahmefehler wird mit Grund vermerkt', async () => {
		antwort = {
			items: [
				{
					id: 'p1',
					title: 'Projekt 1 neu',
					dates: [termin('t1', 4), termin('t4', 5), termin('t9', 2)]
				},
				{ id: 'p2', title: 'Projekt 2', dates: [] }
			]
		};
		const { db } = dbm;
		await db.execute(
			sql`alter table schedule_event add constraint test_fail check (location <> 'Ort A') not valid`
		);
		try {
			const r = await T.runImport({ url: 'https://example.com', token: null, fetcher });
			expect(r).toMatchObject({
				ok: false,
				reason: expect.stringContaining('Übernahme fehlgeschlagen')
			});
			const [run] = await T.listRuns(1);
			expect(run.finishedAt).not.toBeNull();
			expect(run.applied).toBe(false);
		} finally {
			await db.execute(sql`alter table schedule_event drop constraint test_fail`);
		}
	});

	it('Nachprüfung: Projekt von Hand nur mit Ausgangswerten; „Jetzt abrufen“ im Protokoll', async () => {
		const { scoped, db } = dbm;
		await expect(
			scoped(P.verwaltung, (tx) =>
				tx.execute(
					sql`insert into project (source, title, ended) values ('manual', 'Schon beendet', true)`
				)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltung, (tx) =>
				tx.execute(
					sql`insert into project (source, title, last_seen_at) values ('manual', 'Zeit', now())`
				)
			)
		).rejects.toThrow();
		await T.requestRun(who(P.verwaltung));
		const rows = (await db.execute(
			sql`select 1 from audit_log where action = 'schedule.run_requested'`
		)) as unknown as unknown[];
		expect(rows.length).toBeGreaterThan(0);
		const lang = await Pr.createManualProject(who(P.verwaltung), {
			title: 'a'.repeat(119) + '😀',
			subtitle: 'b'.repeat(159) + '😀😀',
			category: ''
		});
		expect(lang.ok).toBe(true);
	});
	it('Probeabruf (0.63.0): nur auf Anfrage, einmal, übernimmt nichts, meldet leere Felder', async () => {
		antwort = {
			items: [
				{ id: 'p-9', title: 'Probe 1', dates: [termin('t-1', 3), termin('t-2', 1)] },
				{ id: 'p-10', title: 'Probe 2', dates: [] }
			]
		};
		const vorher = await dbm.db.execute<{ n: number }>(sql`select count(*)::int as n from project`);
		expect(await T.runProbeIfRequested({ url: 'https://example.com', token: null, fetcher })).toBe(
			false
		);
		await T.requestProbe(
			{ ...mapping, projectSubtitle: 'subtitle', eventKind: 'kind' },
			who(P.verwaltung)
		);
		expect(await T.runProbeIfRequested({ url: 'https://example.com', token: null, fetcher })).toBe(
			true
		);
		// dieselbe Anfrage nicht zweimal
		expect(await T.runProbeIfRequested({ url: 'https://example.com', token: null, fetcher })).toBe(
			false
		);
		const { angefordert, ergebnis } = await T.getProbe();
		expect(ergebnis?.angefordert).toBe(angefordert);
		expect(ergebnis).toMatchObject({
			ok: true,
			projekte: 2,
			termine: 2,
			beispiel: { kennung: 'p-9', titel: 'Probe 1', termine: 2, ort: 'Ort A' },
			leer: ['projectSubtitle', 'eventKind']
		});
		// erster Termin ist der früheste
		expect(new Date(ergebnis!.beispiel!.ersterBeginn!).getTime()).toBeLessThan(
			Date.now() + 2 * 86_400_000
		);
		const nachher = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from project`
		);
		expect(nachher[0].n).toBe(vorher[0].n);
		// falsche Liste: Fehler mit Grund
		await T.requestProbe({ ...mapping, projects: 'fehlt' }, who(P.verwaltung));
		await T.runProbeIfRequested({ url: 'https://example.com', token: null, fetcher });
		expect((await T.getProbe()).ergebnis).toMatchObject({
			ok: false,
			grund: expect.stringContaining('Liste')
		});
		// kaputt abgelegtes Ergebnis wird nicht gezeigt; ungültige Zuordnung aus der Datenbank abgelehnt
		await dbm.db.execute(
			sql`update app_setting set value = jsonb_set(value, '{am}', '"kaputt"') where key = 'terminplan.probe_result'`
		);
		expect((await T.getProbe()).ergebnis).toBeNull();
		await dbm.db.execute(
			sql`update app_setting set value = jsonb_build_object('mapping', jsonb_build_object('projects', '__proto__'), 'at', now()::text) where key = 'terminplan.probe'`
		);
		await T.runProbeIfRequested({ url: 'https://example.com', token: null, fetcher });
		expect((await T.getProbe()).ergebnis).toMatchObject({
			ok: false,
			grund: 'Die Zuordnung ist ungültig.'
		});
	});
});

describe('Terminplan: Abruf über HTTP', () => {
	let server: Server;
	let base = '';
	beforeAll(async () => {
		server = createServer((req, res) => {
			if (req.url === '/weiter') {
				res.writeHead(302, { location: 'http://169.254.169.254/' }).end();
			} else if (req.url === '/gross') {
				res.writeHead(200, { 'content-type': 'application/json' });
				res.end('[' + '1,'.repeat(600_000) + '1]');
			} else if (req.url === '/langsam') {
				res.writeHead(200, { 'content-type': 'application/json' });
				res.write('[');
			} else if (req.url === '/kaputt') {
				res.writeHead(200).end('<html>');
			} else {
				res.writeHead(200, { 'content-type': 'application/json' });
				res.end(JSON.stringify({ auth: req.headers.authorization ?? null }));
			}
		});
		await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	afterAll(() => new Promise<void>((r) => server.close(() => r())));

	it('Weiterleitung, Größe, kein JSON, fremdes http und Zugangsdaten in der Adresse werden abgelehnt', async () => {
		const { fetchJson } = await import('./index.ts');
		const o = { timeoutMs: 5000, maxBytes: 1_000_000 };
		expect(await fetchJson(`${base}/ok`, 'geheim', o)).toEqual({ auth: 'Bearer geheim' });
		await expect(fetchJson(`${base}/weiter`, null, o)).rejects.toThrow('Weiterleitung');
		await expect(fetchJson(`${base}/gross`, null, o)).rejects.toThrow('zu groß');
		await expect(fetchJson(`${base}/kaputt`, null, o)).rejects.toThrow('JSON');
		await expect(
			fetchJson(`${base}/langsam`, null, { timeoutMs: 500, maxBytes: 1000 })
		).rejects.toThrow('Zeitüberschreitung');
		await expect(fetchJson('http://example.com/api', null, o)).rejects.toThrow('https');
		await expect(fetchJson('https://u:p@example.com/api', null, o)).rejects.toThrow('Zugangsdaten');
	});
});
