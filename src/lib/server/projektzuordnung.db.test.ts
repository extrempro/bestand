/** Projekte an Teilen, Kürzel und Stichtag (0.69.0): Rechte, Bereichstrennung, Zusammenführen. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ItemInput } from './teile.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const id = (n: string) => `00000000-0000-4000-8000-0000000000${n}`;
const A = id('a1');
const B = id('a2');
const P = { edit: id('c1'), leser: id('c2'), gast: id('c3'), verwB: id('c4'), verwA: id('c5') };
const HAND = id('b1');
const PLAN = id('b2');
const ALT = id('b3');
const HAND2 = id('b4');
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const input = (over: Partial<ItemInput> = {}): ItemInput => ({
	title: 'Teil eins',
	size: '',
	condition: 'good',
	status: 'stock',
	value: '',
	origin: '',
	weight: '',
	tagIds: [],
	checkId: '',
	place: '',
	note: '',
	attr: () => '',
	...over
});

describe.skipIf(!url)('Projekte an Teilen', () => {
	let T: typeof import('./teile.ts');
	let Z: typeof import('./projektzuordnung.ts');
	let Pr: typeof import('./terminplan/projekte.ts');
	let dbm: typeof import('./db/index.ts');
	let teilA = '';
	let teilB = '';

	const projekte = async (item: string) =>
		(
			(await dbm.db.execute(
				sql`select project_id as p from item_project where item_id = ${item} order by 1`
			)) as unknown as { p: string }[]
		).map((r) => r.p);

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('projektzuordnung');
		T = await import('./teile.ts');
		Z = await import('./projektzuordnung.ts');
		Pr = await import('./terminplan/projekte.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(sql`insert into area (id, slug, name) values
			(${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.edit}, 'e@example.com', 'Ina Beispiel', 'entra'),
			(${P.leser}, 'l@example.com', 'Lea Leser', 'entra'),
			(${P.gast}, 'g@example.com', 'Gina Gast', 'entra'),
			(${P.verwB}, 'b@example.com', 'Ben Beispiel', 'entra'),
			(${P.verwA}, 'v@example.com', 'Eva Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.edit}, ${A}, 'bearbeiten', 'g1'), (${P.leser}, ${A}, 'lesen', 'g2'),
			(${P.gast}, ${A}, 'gast', 'g3'), (${P.verwB}, ${B}, 'verwaltung', 'g4'),
			(${P.verwA}, ${A}, 'verwaltung', 'g5')`);
		await db.execute(sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values
			(${id('d1')}, ${A}, 'Art A', 'none', 'TA'), (${id('d2')}, ${B}, 'Art B', 'none', 'TB')`);
		await db.execute(sql`insert into project (id, source, external_key, title, ended) values
			(${HAND}, 'manual', null, 'Vorhaben', false), (${PLAN}, 'import', 'p1', 'Projekt A', false),
			(${ALT}, 'import', 'p2', 'Projekt Alt', true), (${HAND2}, 'manual', null, 'Vorhaben 2', false)`);
		const a = await T.createItem(who(P.edit), A, id('d1'), '', input({ projectIds: [HAND, PLAN] }));
		const b = await T.createItem(who(P.verwB), B, id('d2'), '', input({ projectIds: [HAND] }));
		if (!a.ok || !b.ok) throw new Error('Testdaten');
		teilA = a.id;
		teilB = b.id;
	});
	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('erfassen, ändern, ohne Angabe unverändert; beendete nur, wenn schon zugeordnet', async () => {
		expect(await projekte(teilA)).toEqual([HAND, PLAN]);
		expect((await T.updateItem(who(P.edit), A, teilA, input())).ok).toBe(true);
		expect(await projekte(teilA)).toEqual([HAND, PLAN]);
		const alt = await T.updateItem(who(P.edit), A, teilA, input({ projectIds: [ALT] }));
		expect(alt.ok).toBe(false);
		expect(await projekte(teilA)).toEqual([HAND, PLAN]);
		await dbm.db.execute(sql`insert into item_project values (${teilA}, ${ALT}, ${A})`);
		expect(
			(await T.updateItem(who(P.edit), A, teilA, input({ projectIds: [ALT, HAND, HAND] }))).ok
		).toBe(true);
		expect(await projekte(teilA)).toEqual([HAND, ALT]);
		// Großbuchstaben in der ID: dieselbe Zuordnung, nichts geht verloren
		await T.updateItem(who(P.edit), A, teilA, input({ projectIds: [ALT, HAND.toUpperCase()] }));
		expect(await projekte(teilA)).toEqual([HAND, ALT]);
		// ungültig, unbekannt, zu viele: nichts ändert sich, beim Erfassen entsteht kein Teil
		const vorher = (await T.countItems(P.leser, A, {})).alle;
		for (const projectIds of [
			['kaputt'],
			[id('ff')],
			Array.from({ length: 21 }, (_, i) => id(String(10 + i)))
		]) {
			const r = await T.createItem(who(P.edit), A, id('d1'), '', input({ projectIds }));
			expect(r.ok ? {} : r.errors).toHaveProperty('projects');
			expect((await T.updateItem(who(P.edit), A, teilA, input({ projectIds }))).ok).toBe(false);
		}
		expect((await T.countItems(P.leser, A, {})).alle).toBe(vorher);
		expect(await projekte(teilA)).toEqual([HAND, ALT]);
	});

	it('Kürzel und Datum: nur Bereichsverwaltung, eindeutig, auch am gelieferten Projekt', async () => {
		const l = (p: string, projekt: string, code: string, startsOn = '') =>
			Pr.labelProject(who(p), projekt, { code, startsOn }).catch(() => ({ ok: false }));
		expect((await l(P.verwB, HAND, 'ab2', '2027-01-15')).ok).toBe(true);
		expect((await Pr.getProject(P.leser, HAND))!.project).toMatchObject({
			code: 'AB2',
			startsOn: '2027-01-15'
		});
		expect((await l(P.verwA, PLAN, 'AB2')).ok).toBe(false);
		expect((await l(P.verwA, PLAN, 'A-B')).ok).toBe(false);
		expect((await l(P.verwA, PLAN, 'AB', '2027-02-30')).ok).toBe(false);
		expect((await l(P.edit, PLAN, 'XY')).ok).toBe(false);
		expect((await l(P.edit, HAND, 'XY')).ok).toBe(false);
		expect((await l(P.gast, HAND, 'XY')).ok).toBe(false);
		expect((await l(P.verwA, id('ff'), 'XY')).ok).toBe(false);
		expect((await Pr.getProject(P.leser, HAND))!.project.code).toBe('AB2');
		// von Hand anlegen mit belegtem Kürzel: nichts entsteht
		const n = (await Pr.countProjects(P.leser)).alle;
		const r = await Pr.createManualProject(who(P.verwA), {
			title: 'Neu',
			subtitle: '',
			category: '',
			code: 'AB2'
		});
		expect(r.ok).toBe(false);
		expect((await Pr.countProjects(P.leser)).alle).toBe(n);
		// Suche nach dem Anfang des Kürzels
		expect((await Pr.listProjects(P.leser, { q: 'ab2' })).map((x) => x.id)).toEqual([HAND]);
		expect(await Pr.listProjects(P.leser, { q: 'b2' })).toEqual([]);
	});

	it('Filter und Suche je Bereich; Gäste sehen und finden die Zuordnung nicht', async () => {
		const liste = async (p: string, bereich: string, f: object) =>
			(await T.listItems(p, bereich, f, 100)).rows.map((r) => r.id);
		expect(await liste(P.leser, A, { projectId: HAND })).toEqual([teilA]);
		expect(await liste(P.leser, A, { projectId: PLAN })).toEqual([]);
		expect(await liste(P.leser, A, { q: 'ab2' })).toEqual([teilA]);
		expect(await liste(P.leser, A, { q: 'vorhaben eins' })).toEqual([teilA]);
		expect(await liste(P.verwB, B, { projectId: HAND })).toEqual([teilB]);
		expect(await liste(P.verwB, A, { projectId: HAND })).toEqual([]);
		expect(await liste(P.gast, A, {})).toContain(teilA);
		expect(await liste(P.gast, A, { projectId: HAND })).toEqual([]);
		expect(await liste(P.gast, A, { q: 'ab2' })).toEqual([]);
		expect(await liste(P.gast, A, { q: 'vorhaben' })).toEqual([]);
		expect((await T.listItems(P.gast, A, {}, 100)).rows.map((r) => r.projects)).toEqual([null]);
		expect((await T.getItem(P.gast, A, teilA))!.projects).toEqual([]);
		expect(await Z.openProjects(P.gast)).toEqual([]);
		expect(await Z.usedProjects(P.gast, A)).toEqual([]);
		expect((await Z.usedProjects(P.leser, A)).map((p) => p.id)).toEqual([HAND, ALT]);
		expect(await Z.usedProjects(P.leser, B)).toEqual([]);
		expect(await Z.itemsPerArea(P.leser, HAND)).toEqual([
			{ slug: 'bereich-a', name: 'Bereich A', n: 1 }
		]);
		expect((await Z.itemsPerArea(P.verwB, HAND)).map((x) => x.slug)).toEqual(['bereich-b']);
	});

	it('Datenbank: Zuordnung nur mit Recht im Bereich und passendem Bereich des Teils', async () => {
		const einfuegen = (p: string, item: string, bereich: string) =>
			dbm.scoped(p, (tx) =>
				tx.execute(
					sql`insert into item_project (item_id, project_id, area_id) values (${item}, ${PLAN}, ${bereich})`
				)
			);
		await expect(einfuegen(P.leser, teilA, A)).rejects.toThrow();
		await expect(einfuegen(P.gast, teilA, A)).rejects.toThrow();
		await expect(einfuegen(P.verwB, teilA, A)).rejects.toThrow();
		await expect(einfuegen(P.verwB, teilA, B)).rejects.toThrow();
		await dbm.scoped(P.leser, (tx) => tx.execute(sql`delete from item_project`));
		await dbm.scoped(P.verwB, (tx) =>
			tx.execute(sql`delete from item_project where item_id = ${teilA}`)
		);
		expect(await projekte(teilA)).toEqual([HAND, ALT]);
		await expect(
			dbm.scoped(P.edit, (tx) => tx.execute(sql`update item_project set project_id = ${PLAN}`))
		).rejects.toThrow();
	});

	it('Etikett: höchstens drei Kürzel, Rest als Zahl; Protokoll nennt die Zuordnung', async () => {
		const { itemLabels } = await import('./pdf/index.ts');
		const t = await T.createItem(who(P.edit), A, id('d1'), '', input());
		if (!t.ok) throw new Error('Testdaten');
		expect((await itemLabels(P.leser, A, t.id))![0].note).toBe('Art A');
		const ids: string[] = [];
		for (const code of ['K1', 'K2', 'K3', 'K4', 'K5']) {
			const n = await Pr.createManualProject(who(P.verwA), {
				title: `Etikett ${code}`,
				subtitle: '',
				category: '',
				code
			});
			if (!n.ok) throw new Error('Testdaten');
			ids.push(n.id);
		}
		await T.updateItem(who(P.edit), A, t.id, input({ projectIds: ids.slice(0, 2) }));
		expect((await itemLabels(P.leser, A, t.id))![0].note).toBe('K1, K2 · Art A');
		await T.updateItem(who(P.edit), A, t.id, input({ projectIds: ids }));
		expect((await itemLabels(P.leser, A, t.id))![0].note).toBe('K1, K2, K3 +2 · Art A');
		const [log] = (await dbm.db.execute(
			sql`select details from audit_log where entity_id = ${t.id} and action = 'item.changed' order by id desc limit 1`
		)) as unknown as { details: { projectsAdded: string[] } }[];
		expect(log.details.projectsAdded).toHaveLength(3);
	});

	it('Datum in der Datenbank begrenzt', async () => {
		await expect(
			dbm.scoped(P.verwA, (tx) =>
				tx.execute(sql`update project_label set starts_on = 'infinity' where project_id = ${HAND}`)
			)
		).rejects.toThrow();
	});

	it('Zusammenführen nimmt Zuordnungen aller Bereiche, Kürzel und Datum mit', async () => {
		// Teil A hat das Ziel schon: keine doppelte Zuordnung
		await dbm.db.execute(sql`insert into item_project values (${teilA}, ${PLAN}, ${A})`);
		expect((await Pr.mergeProject(who(P.verwA), HAND, PLAN)).ok).toBe(true);
		expect(await projekte(teilA)).toEqual([PLAN, ALT]);
		expect(await projekte(teilB)).toEqual([PLAN]);
		expect((await Pr.getProject(P.leser, PLAN))!.project).toMatchObject({
			code: 'AB2',
			startsOn: '2027-01-15'
		});
		expect((await Pr.getProject(P.leser, HAND))!.project.code).toBeNull();
		// danach ist das alte nicht mehr wählbar und bekommt kein Kürzel
		expect((await T.updateItem(who(P.edit), A, teilA, input({ projectIds: [HAND] }))).ok).toBe(
			false
		);
		expect((await Pr.labelProject(who(P.verwA), HAND, { code: 'Q', startsOn: '' })).ok).toBe(false);
		// hat das Ziel ein Kürzel, bleibt es
		await Pr.labelProject(who(P.verwA), HAND2, { code: 'ZWEI', startsOn: '' });
		expect((await Pr.mergeProject(who(P.verwA), HAND2, PLAN)).ok).toBe(true);
		expect((await Pr.getProject(P.leser, PLAN))!.project.code).toBe('AB2');
	});

	it('Zuordnung während einer Zusammenführung bleibt nicht am alten Projekt hängen', async () => {
		const neu = await Pr.createManualProject(who(P.verwA), {
			title: 'Drei',
			subtitle: '',
			category: ''
		});
		if (!neu.ok) throw new Error('Testdaten');
		let weiter = () => {};
		const warten = new Promise<void>((r) => (weiter = r));
		const zusammen = dbm.scoped(P.verwA, async (tx) => {
			await tx.execute(sql`update project set merged_into_id = ${PLAN} where id = ${neu.id}`);
			await warten;
		});
		await new Promise((r) => setTimeout(r, 100));
		const zuordnen = T.updateItem(who(P.edit), A, teilA, input({ projectIds: [neu.id] })).then(
			(r) => (r.ok ? {} : r.errors),
			() => 'Fehlerseite'
		);
		await new Promise((r) => setTimeout(r, 200));
		weiter();
		await zusammen;
		// verständliche Meldung statt Fehlerseite
		expect(await zuordnen).toHaveProperty('projects');
		expect(await projekte(teilA)).not.toContain(neu.id);
	});
});
