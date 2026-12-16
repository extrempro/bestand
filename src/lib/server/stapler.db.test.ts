/** Stapler-Aufträge mit echter Datenbank: welche Zeilen Aufträge sind, Erledigen, Hinweis, Rechte. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TransportInput } from './transporte.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = { id: '00000000-0000-4000-8000-0000000000a1', slug: 'bereich-a' };
const B = { id: '00000000-0000-4000-8000-0000000000a2', slug: 'bereich-b' };
const P = {
	req: '00000000-0000-4000-8000-0000000000c1',
	tr: '00000000-0000-4000-8000-0000000000c2',
	les: '00000000-0000-4000-8000-0000000000c3',
	fremd: '00000000-0000-4000-8000-0000000000c5'
};
const CT = '00000000-0000-4000-8000-0000000000f2';
const ORT = '00000000-0000-4000-8000-0000000000e1';
const TYP = '00000000-0000-4000-8000-0000000000d1';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const input = (codes: string[], over: Partial<TransportInput> = {}): TransportInput => ({
	codes,
	target: 'place',
	placeId: ORT,
	date: '2030-03-10',
	time: '09:00',
	endDate: '',
	endTime: '',
	projectId: '',
	note: '',
	...over
});
const confirm = {
	answer: 'confirm' as const,
	note: '',
	date: '',
	time: '',
	endDate: '',
	endTime: ''
};

describe.skipIf(!url)('Stapler-Aufträge', () => {
	let S: typeof import('./stapler.ts');
	let T: typeof import('./transporte.ts');
	let dbm: typeof import('./db/index.ts');
	const anfragen = async (codes: string[], over: Partial<TransportInput> = {}) => {
		const r = await T.createTransport(who(P.req), A, input(codes, over));
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		return r.id;
	};

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('stapler');
		S = await import('./stapler.ts');
		T = await import('./transporte.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A.id}, 'bereich-a', 'Bereich A'), (${B.id}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.req}, 'r@example.com', 'Ina Beispiel', 'entra'), (${P.tr}, 't@example.com', 'Max Muster', 'entra'),
			(${P.les}, 'l@example.com', 'Lea Lesend', 'entra'), (${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.req}, ${A.id}, 'bearbeiten', 'g1'), (${P.tr}, ${A.id}, 'transport', 'g2'),
			(${P.les}, ${A.id}, 'lesen', 'g3'), (${P.fremd}, ${B.id}, 'transport', 'g4')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A.id}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A.id}, 'Wagen', 2)`
		);
		await db.execute(
			sql`insert into catalog_entry (id, area_id, catalog, label) values (${ORT}, ${A.id}, 'place', 'Ort 1')`
		);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			('00000000-0000-4000-8000-0000000000b1', ${A.id}, 'block', 'Block 1', 'BLOCK1')`);
		await db.execute(sql`insert into location (area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind) values
			(${A.id}, 'slot', '00000000-0000-4000-8000-0000000000b1', '01 A 01', '1A1', 1, 1, 1, 2, 'carrier')`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, slot_id) values
			(${A.id}, 'WG-0001', 'WG1', ${CT}, (select id from location where search_key = '1A1'))`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, outside_place_id) values
			(${A.id}, 'WG-0002', 'WG2', ${CT}, ${ORT})`);
		await db.execute(
			sql`insert into item (area_id, item_type_id, code, search_key, title) values (${A.id}, ${TYP}, 'TL-0001', 'TL1', 'Teil eins')`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	const alle = async (p = P.tr) => {
		const l = await S.listOrders(p, A.id, new Date('2030-03-10T06:00:00Z'));
		return [...l.heute, ...l.woche, ...l.spaeter];
	};

	it('nur bestätigte Transporte; holen aus dem Fach, kein Auftrag für Träger schon außerhalb', async () => {
		const t1 = await anfragen(['WG-0001', 'WG-0002']);
		expect(await alle()).toEqual([]);
		await T.answerTransport(who(P.tr), A, t1, confirm);
		const o = await alle();
		expect(o.map((x) => [x.code, x.kind, x.from, x.to])).toEqual([
			['WG-0001', 'holen', 'Fach 01 A 01', 'Ort 1']
		]);
		const l = await S.listOrders(P.tr, A.id, new Date('2030-03-10T06:00:00Z'));
		expect(l.heute).toHaveLength(1);
		// Zähler in der Navigation passt zur Liste „heute“
		expect(await S.countTodayOrders(P.tr, A.id, new Date('2030-03-10T06:00:00Z'))).toBe(1);
		expect(await S.countTodayOrders(P.tr, A.id, new Date('2030-03-01T06:00:00Z'))).toBe(0);
		expect(await S.countTodayOrders(P.fremd, A.id, new Date('2030-03-10T06:00:00Z'))).toBe(0);
		expect((await S.listOrders(P.tr, A.id, new Date('2030-03-01T06:00:00Z'))).spaeter).toHaveLength(
			1
		);
		// fremder Bereich und andere Rollen ohne Daten bzw. Recht
		expect(await S.listOrders(P.fremd, A.id)).toEqual({ heute: [], woche: [], spaeter: [] });
		expect(await S.getOrder(P.fremd, A.id, o[0].lineId)).toBeNull();
		expect(await S.getOrder(P.tr, B.id, o[0].lineId)).toBeNull();
	});

	it('Erledigen: Zeile einmal; Transport bleibt offen, solange andere Zeilen offen sind; „Nur lesen“ darf nicht', async () => {
		const [o] = await alle();
		expect(await S.finishOrder(who(P.les), A, o.lineId)).toMatchObject({ ok: false });
		expect(await S.finishOrder(who(P.tr), A, o.lineId)).toEqual({ ok: true, transportDone: false });
		expect(await S.finishOrder(who(P.tr), A, o.lineId)).toMatchObject({ ok: false });
		expect(await alle()).toEqual([]);
		const t = (await T.getTransport(P.tr, A.id, o.transportId, true))!;
		expect(t.status).toBe('confirmed');
		expect(t.lines.find((l) => l.code === 'WG-0001')?.doneAt).not.toBeNull();
	});

	it('Bringen ins Lager; sind alle Zeilen erledigt, ist der Transport erledigt mit Hinweis; Hinweis auf weitere Transporte', async () => {
		await dbm.db.execute(
			sql`update carrier set slot_id = null, outside_place_id = ${ORT} where code = 'WG-0001'`
		);
		const t2 = await anfragen(['WG-0001'], { target: 'store', placeId: '' });
		const t3 = await anfragen(['WG-0001', 'TL-0001'], { date: '2030-03-12' });
		const t1 = (await T.listTransports(P.tr, A.id, { status: 'offen' }, true)).find(
			(x) => x.number === 1
		)!.id;
		await T.answerTransport(who(P.tr), A, t2, confirm);
		const [o] = (await alle()).filter((x) => x.transportId === t2);
		expect([o.kind, o.from, o.to]).toEqual(['bringen', 'Ort 1', 'ins Lager']);
		expect(o.also.map((x) => x.id)).toEqual([t1, t3]);
		const d = (await T.getTransport(P.req, A.id, t3, true))!;
		expect(d.lines.find((l) => l.code === 'WG-0001')?.also.map((x) => x.id)).toEqual([t1, t2]);
		expect(d.lines.find((l) => l.code === 'TL-0001')?.also).toEqual([]);
		expect(await S.finishOrder(who(P.tr), A, o.lineId)).toEqual({ ok: true, transportDone: true });
		const t = (await T.getTransport(P.req, A.id, t2, true))!;
		expect(t.status).toBe('done');
		expect(t.events.at(-1)).toMatchObject({ kind: 'done', person: 'Max Muster' });
		const [n] = (await dbm.db.execute(
			sql`select label from notification where person_id = ${P.req} and link like ${'%' + t2}`
		)) as unknown as { label: string }[];
		expect(n.label).toBe('Neuigkeiten zu Transport 2');
		// Transport mit losem Teil: wird nicht automatisch erledigt
		await T.answerTransport(who(P.tr), A, t3, confirm);
		await dbm.db.execute(
			sql`update carrier set slot_id = (select id from location where search_key = '1A1'), outside_place_id = null where code = 'WG-0001'`
		);
		const [o3] = (await alle()).filter((x) => x.transportId === t3);
		expect(await S.finishOrder(who(P.tr), A, o3.lineId)).toEqual({
			ok: true,
			transportDone: false
		});
	});

	it('Parallel abschließen: genau einmal ok, sonst Meldung statt Fehler', async () => {
		await dbm.db.execute(
			sql`update carrier set slot_id = null, outside_place_id = ${ORT} where code = 'WG-0001'`
		);
		const t = await anfragen(['WG-0001'], { target: 'store', placeId: '', date: '2030-03-13' });
		await T.answerTransport(who(P.tr), A, t, confirm);
		const [o] = (await alle()).filter((x) => x.transportId === t);
		expect(o.atTarget).toBe(false);
		const r = await Promise.all(
			Array.from({ length: 6 }, () => S.finishOrder(who(P.tr), A, o.lineId))
		);
		expect(r.filter((x) => x.ok)).toHaveLength(1);
		expect(r.filter((x) => !x.ok)).toHaveLength(5);
		const [n] = (await dbm.db.execute(
			sql`select count(*)::int as n from transport_event where transport_id = ${t} and kind = 'done'`
		)) as unknown as { n: number }[];
		expect(n.n).toBe(1);
	});

	it('Datenbank: „erledigt“ nur für Träger-Zeilen', async () => {
		const t = (await T.listTransports(P.tr, A.id, { status: 'offen' }, true)).find(
			(x) => x.number === 3
		)!.id;
		await expect(
			dbm.scoped(P.tr, (tx) =>
				tx.execute(
					sql`update transport_line set done_at = now() where transport_id = ${t} and item_id is not null`
				)
			)
		).rejects.toThrow();
	});

	it('Hinweis „erledigt“ nur an Personen mit Rolle im Bereich', async () => {
		const B2 = await import('./benachrichtigungen.ts');
		const n = {
			areaId: A.id,
			kind: 'transport.done',
			label: 'Neuigkeiten zu Transport 9',
			link: '/bereich/bereich-a/transporte/x9'
		};
		expect(await B2.notify([P.req, P.fremd], n)).toBe(1);
		expect(await B2.notify([P.fremd], { ...n, areaId: null, link: '/x9' })).toBe(1);
	});

	it('Ziel erreicht erkennen (nach abgebrochenem Versuch)', async () => {
		const o = { kind: 'holen' as const, targetPlaceId: ORT };
		expect(S.atGoal(o as never, { slotId: null, outsidePlaceId: ORT })).toBe(true);
		expect(S.atGoal(o as never, { slotId: 'x', outsidePlaceId: null })).toBe(false);
		expect(S.atGoal({ kind: 'bringen' } as never, { slotId: 'x', outsidePlaceId: null })).toBe(
			true
		);
	});
});
