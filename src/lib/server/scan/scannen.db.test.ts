/** Scannen mit echter Datenbank: Erkennen, Beladen, Status; Rechte und Bereichstrennung. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	bearbeiten: '00000000-0000-4000-8000-0000000000c1',
	transport: '00000000-0000-4000-8000-0000000000c2',
	fremd: '00000000-0000-4000-8000-0000000000c4'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const CT = '00000000-0000-4000-8000-0000000000f2';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe.skipIf(!url)('Scannen', () => {
	let S: typeof import('./scannen.ts');
	let dbm: typeof import('../db/index.ts');
	const id = async (q: ReturnType<typeof sql>) =>
		((await dbm.db.execute(q)) as unknown as { id: string }[])[0].id;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('scannen');
		S = await import('./scannen.ts');
		dbm = await import('../db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.bearbeiten}, 'b@example.com', 'Ina Beispiel', 'entra'),
				(${P.transport}, 't@example.com', 'Max Muster', 'entra'),
				(${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.bearbeiten}, ${A}, 'bearbeiten', 'g1'),
				(${P.transport}, ${A}, 'transport', 'g2'),
				(${P.fremd}, ${B}, 'verwaltung', 'g3')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A}, 'Wagen', 2)`
		);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id) values
			(${A}, 'WG-0001', 'WG1', ${CT}), (${A}, 'WG-0002', 'WG2', ${CT})`);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			('00000000-0000-4000-8000-0000000000f1', ${A}, 'surface', 'Fläche 1', 'FLÄCHE1')`);
		await db.execute(sql`insert into location (area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind) values
			(${A}, 'slot', '00000000-0000-4000-8000-0000000000f1', 'Feld 1', 'FELD1', 1, 2, 'parts')`);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, slot_id)
			select ${A}, ${TYP}, 'TL-' || lpad(n::text, 4, '0'), 'TL' || n, 'Teil ' || n,
				(select id from location where search_key = 'FELD1')
			from generate_series(1, 3) n`);
		await db.execute(sql`update item set status = 'retired' where code = 'TL-0003'`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('erkennt Träger, Fach und Teil unabhängig von der Schreibweise; fremder Bereich nichts', async () => {
		expect(await S.identify(P.transport, A, 'wg 1')).toMatchObject({
			kind: 'carrier',
			label: 'WG-0001',
			where: 'außerhalb'
		});
		expect(await S.identify(P.transport, A, 'feld1')).toMatchObject({
			kind: 'slot',
			label: 'Feld 1',
			info: 'Fläche 1'
		});
		expect(await S.identify(P.transport, A, 'TL0002')).toMatchObject({
			kind: 'item',
			label: 'TL-0002',
			where: 'Fach Feld 1'
		});
		expect(await S.identify(P.transport, A, 'xx-9')).toBeNull();
		expect(await S.identify(P.transport, A, "'; drop table item; --")).toBeNull();
		expect(await S.identify(P.transport, A, 'x'.repeat(41))).toBeNull();
		expect(await S.identify(P.fremd, A, 'WG-0001')).toBeNull();
		// ohne Profil „Träger“ werden Träger nicht erkannt
		expect(await S.identify(P.transport, A, 'wg 1', false)).toBeNull();
	});

	it('Beladen: Teil auf Träger mit Verlauf; ausgesondert abgelehnt; Transport und fremder Bereich nicht', async () => {
		const wg = await id(sql`select id from carrier where code = 'WG-0001'`);
		const t1 = await id(sql`select id from item where code = 'TL-0001'`);
		const t3 = await id(sql`select id from item where code = 'TL-0003'`);
		expect(await S.loadItem(who(P.bearbeiten), A, t1, wg)).toEqual({ ok: true, label: 'TL-0001' });
		expect(await S.loadItem(who(P.bearbeiten), A, t1, wg)).toMatchObject({
			ok: true,
			note: 'liegt schon darauf'
		});
		expect(await S.loadItem(who(P.bearbeiten), A, t3, wg)).toMatchObject({ ok: false });
		expect((await S.identify(P.bearbeiten, A, 'TL-0001'))!.where).toBe('auf WG-0001');
		const [ev] = (await dbm.db.execute(
			sql`select kind, from_slot_id is not null as von, to_carrier_id = ${wg} as nach from item_event where item_id = ${t1}`
		)) as unknown as { kind: string; von: boolean; nach: boolean }[];
		expect(ev).toEqual({ kind: 'moved', von: true, nach: true });
		const t2 = await id(sql`select id from item where code = 'TL-0002'`);
		expect((await S.loadItem(who(P.transport), A, t2, wg)).ok).toBe(false);
		expect((await S.loadItem(who(P.fremd), B, t2, wg)).ok).toBe(false);
		expect((await S.identify(P.bearbeiten, A, 'TL-0002'))!.where).toBe('Fach Feld 1');
	});

	it('Status setzen mit Verlauf; Transport darf nicht; unbekannter Status abgelehnt', async () => {
		const t2 = await id(sql`select id from item where code = 'TL-0002'`);
		expect(await S.setItemStatus(who(P.bearbeiten), A, t2, 'out')).toEqual({
			ok: true,
			label: 'TL-0002'
		});
		expect(await S.setItemStatus(who(P.bearbeiten), A, t2, 'out')).toMatchObject({
			ok: true,
			note: expect.any(String)
		});
		expect((await S.setItemStatus(who(P.bearbeiten), A, t2, 'weg')).ok).toBe(false);
		expect((await S.setItemStatus(who(P.transport), A, t2, 'stock')).ok).toBe(false);
		const rows = (await dbm.db.execute(
			sql`select details from item_event where item_id = ${t2} and kind = 'status'`
		)) as unknown as { details: { from: string; to: string } }[];
		expect(rows.map((r) => r.details)).toEqual([{ from: 'stock', to: 'out' }]);
	});
});
