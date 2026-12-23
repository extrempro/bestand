/** Merklisten mit echter Datenbank: eigene und geteilte Listen, Rechte (RLS), Grenzen, Löschfrist. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	ina: '00000000-0000-4000-8000-0000000000c1',
	max: '00000000-0000-4000-8000-0000000000c2',
	fremd: '00000000-0000-4000-8000-0000000000c3'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const TYP_B = '00000000-0000-4000-8000-0000000000d3';
const CT = '00000000-0000-4000-8000-0000000000d4';
const ITEM = '00000000-0000-4000-8000-0000000000e1';
const ITEM_B = '00000000-0000-4000-8000-0000000000e2';
const CAR = '00000000-0000-4000-8000-0000000000e3';
const SI = '00000000-0000-4000-8000-0000000000e4';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe.skipIf(!url)('Merklisten', () => {
	let L: typeof import('./merklisten.ts');
	let dbm: typeof import('./db/index.ts');
	let liste = '';

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('merklisten');
		L = await import('./merklisten.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.ina}, 'ina@example.com', 'Ina Beispiel', 'entra'), (${P.max}, 'max@example.com', 'Max Muster', 'entra'),
			(${P.fremd}, 'ben@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.ina}, ${A}, 'lesen', 'g1'), (${P.max}, ${A}, 'bearbeiten', 'g2'), (${P.fremd}, ${B}, 'verwaltung', 'g3')`);
		await db.execute(sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values
			(${TYP}, ${A}, 'Teil', 'none', 'TL'), (${TYP_B}, ${B}, 'Teil', 'none', 'TB')`);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A}, 'Wagen', 2)`
		);
		await db.execute(sql`insert into item (id, area_id, item_type_id, code, search_key, title) values
			(${ITEM}, ${A}, ${TYP}, 'TL-0001', 'TL1', 'Teil eins'), (${ITEM_B}, ${B}, ${TYP_B}, 'TB-0001', 'TB1', 'Teil B')`);
		await db.execute(
			sql`insert into carrier (id, area_id, code, search_key, carrier_type_id, outside_note) values (${CAR}, ${A}, 'WG-0001', 'WG1', ${CT}, 'Werkstatt')`
		);
		await db.execute(
			sql`insert into stock_item (id, area_id, item_type_id, code, search_key, title) values (${SI}, ${A}, ${TYP}, 'TL-0100', 'TL100', 'Kleinteile')`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Merken ohne Liste legt „Merkliste“ an; Teil, Träger, Mengenartikel; doppelt wird übergangen', async () => {
		const r = await L.addEntry(who(P.ina), A, { listId: '', kind: 'teil', targetId: ITEM });
		expect(r).toMatchObject({ ok: true, listName: 'Merkliste', added: true });
		if (!r.ok) throw new Error();
		liste = r.listId;
		expect(
			await L.addEntry(who(P.ina), A, { listId: '', kind: 'teil', targetId: ITEM })
		).toMatchObject({
			ok: true,
			listId: liste,
			added: false
		});
		await L.addEntry(who(P.ina), A, { listId: liste, kind: 'traeger', targetId: CAR });
		await L.addEntry(who(P.ina), A, { listId: liste, kind: 'menge', targetId: SI });
		const l = (await L.getList(P.ina, A, liste))!;
		expect(l.entries.map((e) => [e.kind, e.code, e.place])).toEqual([
			['teil', 'TL-0001', '–'],
			['traeger', 'WG-0001', 'Werkstatt'],
			['menge', 'TL-0100', 'Bestand 0 Stück']
		]);
		expect(l.mine).toBe(true);
		// Ziel aus anderem Bereich bzw. unbekannt
		expect(
			await L.addEntry(who(P.ina), A, { listId: liste, kind: 'teil', targetId: ITEM_B })
		).toMatchObject({ ok: false });
		expect(
			await L.addEntry(who(P.ina), A, { listId: liste, kind: 'teil', targetId: 'x' })
		).toMatchObject({ ok: false });
	});

	it('Fotos zur Liste: das erste fertige je Teil, nur aus dem eigenen Bereich', async () => {
		const f = (n: number) => `00000000-0000-4000-8000-0000000000f${n}`;
		await dbm.db.execute(sql`insert into file (id, area_id, mime, size, status, sha256) values
			(${f(1)}, ${A}, 'image/webp', 1, 'pending', null), (${f(2)}, ${A}, 'image/webp', 1, 'ready', ${'a'.repeat(64)}),
			(${f(3)}, ${A}, 'image/webp', 1, 'ready', ${'b'.repeat(64)}), (${f(4)}, ${B}, 'image/webp', 1, 'ready', ${'c'.repeat(64)})`);
		await dbm.db.execute(sql`insert into item_photo (area_id, item_id, file_id, sort) values
			(${A}, ${ITEM}, ${f(1)}, 0), (${A}, ${ITEM}, ${f(3)}, 2), (${A}, ${ITEM}, ${f(2)}, 1), (${B}, ${ITEM_B}, ${f(4)}, 0)`);
		expect([...(await L.listPhotos(P.ina, A, [ITEM, ITEM_B]))]).toEqual([[ITEM, f(2)]]);
		expect((await L.listPhotos(P.fremd, A, [ITEM])).size).toBe(0);
		expect((await L.listPhotos(P.ina, A, [])).size).toBe(0);
	});

	it('nicht geteilt: nur die Besitzerin; geteilt: alle Rollen des Bereichs lesen, ändern nur die Besitzerin', async () => {
		expect(await L.getList(P.max, A, liste)).toBeNull();
		expect((await L.listLists(P.max, A)).shared).toEqual([]);
		expect(await L.updateList(who(P.max), A, liste, { shared: true })).toMatchObject({ ok: false });
		expect(await L.updateList(who(P.ina), A, liste, { shared: true, name: '  Probe  A ' })).toEqual(
			{ ok: true }
		);
		const l = (await L.getList(P.max, A, liste))!;
		expect([l.name, l.mine, l.entries.length]).toEqual(['Probe A', false, 3]);
		expect((await L.listLists(P.max, A)).shared).toMatchObject([
			{ name: 'Probe A', owner: 'Ina Beispiel', entries: 3 }
		]);
		// fremder Bereich sieht nichts, auch nicht über die richtige ID
		expect(await L.getList(P.fremd, A, liste)).toBeNull();
		expect(await L.getList(P.fremd, B, liste)).toBeNull();
		// andere dürfen weder ergänzen noch entfernen noch löschen
		expect(
			await L.addEntry(who(P.max), A, { listId: liste, kind: 'teil', targetId: ITEM })
		).toMatchObject({ ok: false });
		expect(await L.removeEntry(who(P.max), A, liste, l.entries[0].id)).toBe(false);
		expect(await L.deleteList(who(P.max), A, liste)).toBe(false);
		// auch direkt in der Datenbank (RLS)
		await expect(
			dbm.scoped(P.max, (tx) =>
				tx.execute(
					sql`insert into watchlist_entry (area_id, watchlist_id, item_id) values (${A}, ${liste}, ${ITEM})`
				)
			)
		).rejects.toThrow();
		await expect(
			dbm.scoped(P.max, (tx) =>
				tx.execute(
					sql`insert into watchlist (area_id, owner_id, name) values (${A}, ${P.ina}, 'fremd')`
				)
			)
		).rejects.toThrow();
		const del = await dbm.scoped(P.max, (tx) =>
			tx.execute(sql`delete from watchlist where id = ${liste} returning id`)
		);
		expect((del as unknown as unknown[]).length).toBe(0);
		// Eintrag mit Ziel aus anderem Bereich scheitert am Fremdschlüssel
		await expect(
			dbm.scoped(P.ina, (tx) =>
				tx.execute(
					sql`insert into watchlist_entry (area_id, watchlist_id, item_id) values (${A}, ${liste}, ${ITEM_B})`
				)
			)
		).rejects.toThrow();
	});

	it('geteilte Liste verschwindet, wenn die Besitzerin keine Rolle mehr im Bereich hat', async () => {
		expect(await L.getList(P.max, A, liste)).not.toBeNull();
		await dbm.db.execute(sql`delete from person_area_role where person_id = ${P.ina}`);
		expect(await L.getList(P.max, A, liste)).toBeNull();
		expect((await L.listLists(P.max, A)).shared).toEqual([]);
		await dbm.db.execute(
			sql`insert into person_area_role (person_id, area_id, role, group_id) values (${P.ina}, ${A}, 'lesen', 'g1')`
		);
		expect(await L.getList(P.max, A, liste)).not.toBeNull();
	});

	it('fehlgeschlagenes Merken legt keine Liste an; parallel höchstens eine neue „Merkliste“; zu lange Namen abgelehnt', async () => {
		const vorher = (await L.listLists(P.fremd, B)).mine.length;
		expect(
			await L.addEntry(who(P.fremd), B, { listId: '', kind: 'teil', targetId: ITEM })
		).toMatchObject({ ok: false });
		expect((await L.listLists(P.fremd, B)).mine).toHaveLength(vorher);
		const r = await Promise.all(
			Array.from({ length: 6 }, () =>
				L.addEntry(who(P.fremd), B, { listId: '', kind: 'teil', targetId: ITEM_B })
			)
		);
		expect(r.every((x) => x.ok)).toBe(true);
		expect((await L.listLists(P.fremd, B)).mine).toHaveLength(vorher + 1);
		expect(await L.createList(who(P.fremd), B, 'x'.repeat(61))).toMatchObject({ ok: false });
		expect(await L.createList(who(P.fremd), B, 'x'.repeat(60))).toMatchObject({ ok: true });
	});

	it('Besitzerin entfernt Einträge und löscht die Liste; höchstens 50 Listen; Löschfrist', async () => {
		const l = (await L.getList(P.ina, A, liste))!;
		expect(await L.removeEntry(who(P.ina), A, liste, l.entries[0].id)).toBe(true);
		expect((await L.getList(P.ina, A, liste))!.entries).toHaveLength(2);
		expect(await L.deleteList(who(P.ina), A, liste)).toBe(true);
		expect(await L.getList(P.ina, A, liste)).toBeNull();
		for (let i = 0; i < 50; i++)
			expect((await L.createList(who(P.max), A, `Liste ${i}`)).ok).toBe(true);
		expect(await L.createList(who(P.max), A, 'zu viel')).toEqual({
			ok: false,
			message: 'Höchstens 50 Merklisten je Bereich.'
		});
		expect(await L.createList(who(P.ina), A, '   ')).toMatchObject({ ok: false });
		await dbm.db.execute(
			sql`update watchlist set updated_at = now() - interval '13 months' where name like 'Liste 1%'`
		);
		expect(await L.deleteStaleLists()).toBe(11);
	});
});
