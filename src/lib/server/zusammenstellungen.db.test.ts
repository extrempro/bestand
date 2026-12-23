/** Zusammenstellungen (0.71.0): Rechte, Bereichstrennung, Nummern, Hinweis beim Transport. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const id = (n: string) => `00000000-0000-4000-8000-0000000000${n}`;
const A = id('a1');
const B = id('a2');
const P = { edit: id('c1'), leser: id('c2'), gast: id('c3'), verwB: id('c4'), trans: id('c5') };
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const T = (n: number) => id(`e${n}`);

describe.skipIf(!url)('Zusammenstellungen', () => {
	let Z: typeof import('./zusammenstellungen.ts');
	let Tr: typeof import('./transporte.ts');
	let L: typeof import('./teile.ts');
	let dbm: typeof import('./db/index.ts');
	let g = '';

	const nummern = async (group = g) =>
		(await Z.getGroup(P.edit, A, group))!.members.map((m) => `${m.code} ${m.number}`);
	const neu = async (name: string, person = P.edit, area = A) => {
		const r = await Z.createGroup(who(person), area, name);
		return r.ok ? r.id : r.message;
	};

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('zusammenstellungen');
		Z = await import('./zusammenstellungen.ts');
		Tr = await import('./transporte.ts');
		L = await import('./teile.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(sql`insert into area (id, slug, name) values
			(${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.edit}, 'e@example.com', 'Ina Beispiel', 'entra'),
			(${P.leser}, 'l@example.com', 'Lea Leser', 'entra'),
			(${P.gast}, 'g@example.com', 'Gina Gast', 'entra'),
			(${P.verwB}, 'b@example.com', 'Ben Beispiel', 'entra'),
			(${P.trans}, 't@example.com', 'Tom Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.edit}, ${A}, 'bearbeiten', 'g1'), (${P.leser}, ${A}, 'lesen', 'g2'),
			(${P.gast}, ${A}, 'gast', 'g3'), (${P.verwB}, ${B}, 'verwaltung', 'g4'),
			(${P.trans}, ${A}, 'transport', 'g5')`);
		await db.execute(sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values
			(${id('d1')}, ${A}, 'Art A', 'none', 'TA'), (${id('d2')}, ${B}, 'Art B', 'none', 'TB')`);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${id('d3')}, ${A}, 'Wagen', 2)`
		);
		await db.execute(sql`insert into carrier (id, area_id, carrier_type_id, code, search_key)
			values (${id('d4')}, ${A}, ${id('d3')}, 'WG-0001', 'WG1')`);
		for (const n of [1, 2, 3, 4, 5])
			await db.execute(sql`insert into item (id, area_id, item_type_id, code, search_key, title, carrier_id)
				values (${T(n)}, ${A}, ${id('d1')}, ${`TA-000${n}`}, ${`TA${n}`}, ${`Teil ${n}`}, ${n === 2 ? id('d4') : null})`);
		await db.execute(sql`insert into item (id, area_id, item_type_id, code, search_key, title)
			values (${T(9)}, ${B}, ${id('d2')}, 'TB-0001', 'TB1', 'Fremd')`);
		g = await neu('Set eins');
	}, 60_000);

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Name: Pflicht, Länge, je Bereich eindeutig ohne Groß/Klein', async () => {
		expect(await neu('  ')).toMatch(/Namen/);
		expect(await neu('x'.repeat(81))).toMatch(/Namen/);
		expect(await neu('SET EINS')).toMatch(/schon/);
		expect(await neu('Set eins', P.verwB, B)).toMatch(/^[0-9a-f-]{36}$/);
	});

	it('nur Bearbeiten und Bereichsverwaltung schreiben, auch an der Datenbank', async () => {
		for (const p of [P.leser, P.gast, P.trans, P.verwB]) {
			expect(await neu('Fremd', p)).toMatch(/Kein Recht/);
			expect((await Z.addMembers(who(p), A, g, ['TA-0001'])).ok, p).toBe(false);
			expect((await Z.renameGroup(who(p), A, g, 'Neu')).ok).toBe(false);
			expect(await Z.dissolveGroup(who(p), A, g)).toBe(false);
		}
		expect((await Z.getGroup(P.edit, A, g))!.name).toBe('Set eins');
	});

	it('Hinzufügen: alles oder nichts, Nummern in der Reihenfolge', async () => {
		const no = await Z.addMembers(who(P.edit), A, g, ['TA-0001', 'TB-0001', 'gibt es nicht!']);
		expect(no).toMatchObject({ ok: false });
		expect((no as { message: string }).message).toContain('TB-0001');
		expect(await nummern()).toEqual([]);
		expect(await Z.addMembers(who(P.edit), A, g, ['ta-1', 'TA-0002', 'TA-0001'])).toEqual({
			ok: true,
			added: 2
		});
		expect(await Z.addMembers(who(P.edit), A, g, ['TA-0002', 'TA-0003'])).toMatchObject({
			added: 1
		});
		expect(await nummern()).toEqual(['TA-0001 1/3', 'TA-0002 2/3', 'TA-0003 3/3']);
	});

	it('ein Teil gehört höchstens zu einer; fremder Bereich auch an der Datenbank unmöglich', async () => {
		const zwei = await neu('Set zwei');
		const r = await Z.addMembers(who(P.edit), A, zwei, ['TA-0004', 'TA-0001']);
		expect(r).toMatchObject({ ok: false });
		expect((r as { message: string }).message).toContain('Set eins');
		expect(await nummern(zwei)).toEqual([]);
		await expect(
			dbm.db.execute(
				sql`insert into item_group_member (item_id, group_id, area_id, position) values (${T(9)}, ${g}, ${A}, 9)`
			)
		).rejects.toThrow();
		// zwei gleichzeitig: genau eine gewinnt, ohne Absturz
		const [x, y] = await Promise.all([
			Z.addMembers(who(P.edit), A, zwei, ['TA-0004']),
			Z.addMembers(who(P.edit), A, g, ['TA-0004'])
		]);
		expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
		expect(await Z.dissolveGroup(who(P.edit), A, zwei)).toBe(true);
		await Z.removeMember(who(P.edit), A, g, T(4));
	});

	it('Verschieben und Entfernen; Unbekanntes ändert nichts', async () => {
		expect(await Z.moveMember(who(P.edit), A, g, T(3), 'hoch')).toBe(true);
		expect(await nummern()).toEqual(['TA-0001 1/3', 'TA-0003 2/3', 'TA-0002 3/3']);
		expect(await Z.moveMember(who(P.edit), A, g, T(1), 'hoch')).toBe(true);
		expect(await Z.moveMember(who(P.edit), A, g, T(5), 'hoch')).toBe(false);
		expect(await Z.moveMember(who(P.edit), A, g, T(1), 'quer')).toBe(false);
		expect(await Z.moveMember(who(P.leser), A, g, T(3), 'runter')).toBe(false);
		expect(await Z.removeMember(who(P.leser), A, g, T(3))).toBe(false);
		expect(await nummern()).toHaveLength(3);
	});

	it('Ausgesonderte zählen nicht mit und lassen sich nicht hinzufügen', async () => {
		await dbm.db.execute(sql`update item set status = 'retired' where id in (${T(3)}, ${T(5)})`);
		expect(await nummern()).toEqual(['TA-0001 1/2', 'TA-0003 null', 'TA-0002 2/2']);
		expect((await Z.listGroups(P.leser, A))[0]).toMatchObject({ name: 'Set eins', members: 2 });
		expect(await Z.addMembers(who(P.edit), A, g, ['TA-0005'])).toMatchObject({ ok: false });
		await dbm.db.execute(sql`update item set status = 'stock' where id in (${T(3)}, ${T(5)})`);
	});

	it('Gäste und fremde Bereiche sehen nichts; Detailseite zeigt die Nummer', async () => {
		for (const p of [P.gast, P.verwB]) {
			expect(await Z.listGroups(p, A)).toEqual([]);
			expect(await Z.getGroup(p, A, g)).toBeNull();
		}
		expect(await Z.getGroup(P.edit, B, g)).toBeNull();
		expect((await L.getItem(P.leser, A, T(3)))!.group).toMatchObject({ id: g, number: '2/3' });
		expect((await L.getItem(P.gast, A, T(3)))?.group ?? null).toBeNull();
	});

	it('Kennung im Transport: Zusammenstellung des Teils und der Ladung, sonst leer', async () => {
		const erwartet = {
			id: g,
			name: 'Set eins',
			members: [
				{ code: 'TA-0001', carrier: null },
				{ code: 'TA-0003', carrier: null },
				{ code: 'TA-0002', carrier: 'WG-0001' }
			]
		};
		expect((await Tr.lookupCode(P.edit, A, 'TA-0001'))!.gruppen).toEqual([erwartet]);
		expect((await Tr.lookupCode(P.edit, A, 'WG-0001'))!.gruppen).toEqual([erwartet]);
		expect((await Tr.lookupCode(P.edit, A, 'TA-0004'))!.gruppen).toEqual([]);
	});

	it('höchstens 50 Teile, auch bei mehreren Aufrufen; Auflösen lässt die Teile stehen', async () => {
		await dbm.db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title)
			select ${A}, ${id('d1')}, 'TA-' || n, 'TA' || n, 'Teil' from generate_series(1000, 1049) n`);
		const codes = Array.from({ length: 50 }, (_, i) => `TA-${1000 + i}`);
		expect(await Z.addMembers(who(P.edit), A, g, codes)).toMatchObject({ ok: false });
		expect(await Z.addMembers(who(P.edit), A, g, codes.slice(0, 47))).toMatchObject({ added: 47 });
		expect(await Z.addMembers(who(P.edit), A, g, codes.slice(47))).toMatchObject({ ok: false });
		expect(await Z.renameGroup(who(P.edit), A, g, 'Set neu')).toEqual({ ok: true });
		expect(await Z.dissolveGroup(who(P.edit), A, g)).toBe(true);
		const [{ n }] = (await dbm.db.execute(
			sql`select count(*)::int as n from item where area_id = ${A}`
		)) as unknown as { n: number }[];
		expect(n).toBe(55);
		const log = (await dbm.db.execute(
			sql`select distinct action from audit_log where action like 'group.%' order by 1`
		)) as unknown as { action: string }[];
		expect(log.map((l) => l.action)).toEqual([
			'group.created',
			'group.dissolved',
			'group.members',
			'group.renamed'
		]);
	});
});
