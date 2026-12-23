/** Löschfrist mit echter Datenbank: Personenbezug alter Einträge entfernen, Einträge bleiben. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const P = '00000000-0000-4000-8000-0000000000c1';
const CT = '00000000-0000-4000-8000-0000000000f2';
const TYP = '00000000-0000-4000-8000-0000000000d1';
const SI = '00000000-0000-4000-8000-0000000000d2';
const BLOCK = '00000000-0000-4000-8000-0000000000b1';
const SLOT = '00000000-0000-4000-8000-0000000000b2';
const CAR = '00000000-0000-4000-8000-0000000000e1';
const ITEM = '00000000-0000-4000-8000-0000000000e2';
const ALT = '2020-03-01T10:00:00Z';
const NEU = '2026-03-01T10:00:00Z';
const STICHTAG = new Date('2024-01-01T00:00:00Z');

describe.skipIf(!url)('Löschfrist im Verlauf', () => {
	let L: typeof import('./loeschfrist.ts');
	let dbm: typeof import('./db/index.ts');
	const rows = async <T>(q: ReturnType<typeof sql>) => (await dbm.db.execute(q)) as unknown as T[];

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('loeschfrist');
		L = await import('./loeschfrist.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A')`
		);
		await db.execute(
			sql`insert into person (id, email, display_name, auth_source) values (${P}, 'p@example.com', 'Ina Beispiel', 'entra')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A}, 'Wagen', 2)`
		);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A}, 'Teil', 'none', 'TL')`
		);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			(${BLOCK}, ${A}, 'block', 'Block 1', 'BLOCK1')`);
		await db.execute(sql`insert into location (id, area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind) values
			(${SLOT}, ${A}, 'slot', ${BLOCK}, '01 A 01', '1A1', 1, 1, 1, 2, 'mixed')`);
		await db.execute(
			sql`insert into carrier (id, area_id, code, search_key, carrier_type_id) values (${CAR}, ${A}, 'WG-0001', 'WG1', ${CT})`
		);
		await db.execute(
			sql`insert into item (id, area_id, item_type_id, code, search_key, title) values (${ITEM}, ${A}, ${TYP}, 'TL-0001', 'TL1', 'Teil eins')`
		);
		await db.execute(
			sql`insert into stock_item (id, area_id, item_type_id, code, search_key, title) values (${SI}, ${A}, ${TYP}, 'MA-0001', 'MA1', 'Menge eins')`
		);
		for (const at of [ALT, NEU]) {
			await db.execute(
				sql`insert into carrier_movement (area_id, carrier_id, to_slot_id, person_id, at) values (${A}, ${CAR}, ${SLOT}, ${P}, ${at})`
			);
			await db.execute(
				sql`insert into item_event (area_id, item_id, kind, person_id, at) values (${A}, ${ITEM}, 'created', ${P}, ${at})`
			);
			await db.execute(
				sql`insert into stock_event (area_id, stock_item_id, slot_id, delta, person_id, at) values (${A}, ${SI}, ${SLOT}, 1, ${P}, ${at})`
			);
		}
		// Transporte: alt erledigt, alt zurückgezogen, alt noch offen, neu erledigt
		for (const [n, status, at] of [
			[1, 'done', ALT],
			[2, 'withdrawn', ALT],
			[3, 'confirmed', ALT],
			[4, 'done', NEU]
		] as const) {
			const [t] = await rows<{
				id: string;
			}>(sql`insert into transport (area_id, number, status, target, starts_at, requested_by)
				values (${A}, ${n}, ${status}, 'store', ${at}, ${P}) returning id`);
			await db.execute(
				sql`update transport set updated_at = ${at}, created_at = ${at} where id = ${t.id}`
			);
			await db.execute(
				sql`update transport_event set person_id = ${P}, at = ${at} where transport_id = ${t.id}`
			);
		}
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('entfernt nur den Namen alter Einträge und lange unveränderter Transporte, auch offener', async () => {
		const r = await L.anonymizeBefore(STICHTAG);
		expect(r).toEqual({
			carrierMovements: 1,
			itemEvents: 1,
			stockEvents: 1,
			transports: 3,
			transportEvents: 3,
			repairs: 0,
			repairEvents: 0
		});
		for (const t of ['carrier_movement', 'item_event', 'stock_event']) {
			const x = await rows<{ at: string; person_id: string | null }>(
				sql`select at::text, person_id from ${sql.identifier(t)} order by at`
			);
			expect(x).toHaveLength(2);
			expect(x.map((y) => y.person_id)).toEqual([null, P]);
		}
		const tr = await rows<{ number: number; requested_by: string | null; updated_at: Date }>(
			sql`select number, requested_by, updated_at from transport order by number`
		);
		expect(tr.map((t) => [t.number, t.requested_by])).toEqual([
			[1, null],
			[2, null],
			[3, null],
			[4, P]
		]);
		// Abschlusszeit bleibt
		expect(new Date(tr[0].updated_at).toISOString()).toBe('2020-03-01T10:00:00.000Z');
		const ev = await rows<{
			number: number;
			person_id: string | null;
		}>(sql`select t.number, e.person_id
			from transport_event e join transport t on t.id = e.transport_id order by t.number`);
		expect(ev.map((e) => [e.number, e.person_id])).toEqual([
			[1, null],
			[2, null],
			[3, null],
			[4, P]
		]);
	});

	it('offener Transport ohne Namen: Zurückziehen bleibt auch in der Datenbank verboten', async () => {
		const { db, scoped } = dbm;
		const T = '00000000-0000-4000-8000-0000000000c2';
		await db.execute(
			sql`insert into person (id, email, display_name, auth_source) values (${T}, 't@example.com', 'Tom Muster', 'entra')`
		);
		await db.execute(
			sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at) values (${T}, ${A}, 'transport', 'app', now())`
		);
		const fehler = await scoped(T, (tx) =>
			tx.execute(sql`update transport set status = 'withdrawn' where number = 3`)
		).then(
			() => null,
			(e: { cause?: { code?: string } }) => e.cause?.code
		);
		expect(fehler).toBe('42501');
	});

	it('Grenzen: genau am Stichtag bleibt der Name; spät abgeschlossene Transporte zählen ab Abschluss; kein neuer Verlauf', async () => {
		const { db } = dbm;
		await db.execute(
			sql`insert into carrier_movement (area_id, carrier_id, to_slot_id, person_id, at) values (${A}, ${CAR}, ${SLOT}, ${P}, ${STICHTAG.toISOString()})`
		);
		const [t] = await rows<{
			id: string;
		}>(sql`insert into transport (area_id, number, status, target, starts_at, requested_by)
			values (${A}, 5, 'done', 'store', ${ALT}, ${P}) returning id`);
		await db.execute(
			sql`update transport set created_at = ${ALT}, updated_at = ${NEU} where id = ${t.id}`
		);
		await db.execute(
			sql`update transport_event set person_id = ${P}, at = ${ALT} where transport_id = ${t.id}`
		);
		const [vorher] = await rows<{ n: number }>(sql`select count(*)::int as n from transport_event`);
		const r = await L.anonymizeBefore(STICHTAG);
		expect(r).toEqual({
			carrierMovements: 0,
			itemEvents: 0,
			stockEvents: 0,
			transports: 0,
			transportEvents: 0,
			repairs: 0,
			repairEvents: 0
		});
		const [nachher] = await rows<{ n: number }>(
			sql`select count(*)::int as n from transport_event`
		);
		expect(nachher.n).toBe(vorher.n);
		const [e] = await rows<{ person_id: string | null }>(
			sql`select person_id from transport_event where transport_id = ${t.id}`
		);
		expect(e.person_id).toBe(P);
	});

	it('ein zweiter Lauf ändert nichts; Stichtag aus der Umgebung', async () => {
		expect(await L.anonymizeBefore(STICHTAG)).toEqual({
			carrierMovements: 0,
			itemEvents: 0,
			stockEvents: 0,
			transports: 0,
			transportEvents: 0,
			repairs: 0,
			repairEvents: 0
		});
		const r = await L.applyRetention(new Date('2026-06-01T10:00:00Z'), '01-01');
		expect(r.before.toISOString()).toBe('2023-12-31T23:00:00.000Z');
		expect(r.carrierMovements).toBe(0);
		// Protokoll je Lauf mit Änderungen, ohne Personenbezug
		const log = await rows<{
			action: string;
			actor_id: string | null;
			details: Record<string, unknown>;
		}>(sql`select action, actor_id, details from audit_log where action = 'retention.history'`);
		expect(log).toHaveLength(0);
		await dbm.db.execute(
			sql`insert into item_event (area_id, item_id, kind, person_id, at) values (${A}, ${ITEM}, 'created', ${P}, ${ALT})`
		);
		await L.applyRetention(new Date('2026-06-01T10:00:00Z'), '01-01');
		const [eintrag] = await rows<{ actor_id: string | null; details: Record<string, unknown> }>(
			sql`select actor_id, details from audit_log where action = 'retention.history'`
		);
		expect(eintrag.actor_id).toBeNull();
		expect(eintrag.details).toMatchObject({ stichtag: '2023-12-31T23:00:00.000Z', itemEvents: 1 });
		await expect(L.applyRetention(new Date(), '31-12')).rejects.toThrow(/MM-TT/);
	});
});
