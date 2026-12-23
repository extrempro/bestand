/** Lagermodell mit echter Datenbank (TEST_DATABASE_URL): Regeln und Bereichstrennung. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NumberScheme } from '../lager.ts';

const url = process.env.TEST_DATABASE_URL;
// In der CI nie still überspringen
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	verwaltungA: '00000000-0000-4000-8000-0000000000c1',
	transportA: '00000000-0000-4000-8000-0000000000c2',
	leserA: '00000000-0000-4000-8000-0000000000c3',
	verwaltungB: '00000000-0000-4000-8000-0000000000c4'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

const reihe: NumberScheme = {
	rows: 12,
	levels: 3,
	places: 6,
	steps: [
		{ part: 'row', style: 'number', digits: 2 },
		{ part: 'level', style: 'letter', digits: 1 },
		{ part: 'place', style: 'number', digits: 2 }
	],
	separator: ' ',
	prefix: '',
	levelFromBottom: true
};

describe.skipIf(!url)('Lagermodell', () => {
	let L: typeof import('./lager.ts');
	let dbm: typeof import('./db/index.ts');
	let blockId: string;
	let surfaceId: string;
	const slotId = async (label: string) => {
		const hits = await L.lookup(P.verwaltungA, A, label);
		const hit = hits.find((h) => h.kind === 'slot');
		if (!hit) throw new Error(`Fach ${label} fehlt`);
		return hit.id;
	};
	const typeId = async (name: string) =>
		(await L.listCarrierTypes(P.verwaltungA, A)).find((t) => t.name === name)!.id;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('lager');
		L = await import('./lager.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltungA}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.transportA}, 't@example.com', 'Max Muster', 'entra'),
				(${P.leserA}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.verwaltungB}, 'b@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltungA}, ${A}, 'verwaltung', 'g1'),
				(${P.transportA}, ${A}, 'transport', 'g2'),
				(${P.leserA}, ${A}, 'lesen', 'g3'),
				(${P.verwaltungB}, ${B}, 'verwaltung', 'g4')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Lagerblock: Fächer entstehen nach dem Schema, unterste Ebene gemischt', async () => {
		const r = await L.createBlock(who(P.verwaltungA), A, {
			label: 'Block 1',
			site: 'Lager',
			scheme: reihe,
			capacityHalves: 2,
			slotKind: 'carrier',
			bottomKind: 'mixed'
		});
		expect(r.ok).toBe(true);
		blockId = (r as { id: string }).id;
		const s = await L.getStorage(P.leserA, A, blockId);
		expect(s?.slots).toHaveLength(216);
		expect(s?.slots[0]).toMatchObject({ label: '01 A 01', kind: 'mixed', capacity: 2 });
		expect(s?.slots.find((x) => x.label === '12 C 06')?.kind).toBe('carrier');
	});

	it('doppelte Bezeichnungen im Bereich werden abgelehnt, im anderen Bereich nicht', async () => {
		const again = await L.createBlock(who(P.verwaltungA), A, {
			label: 'Block 2',
			site: '',
			scheme: { ...reihe, rows: 1 },
			capacityHalves: 2,
			slotKind: 'carrier',
			bottomKind: null
		});
		expect(again.ok).toBe(false);
		const inB = await L.createBlock(who(P.verwaltungB), B, {
			label: 'Block B',
			site: '',
			scheme: { ...reihe, rows: 1 },
			capacityHalves: 2,
			slotKind: 'carrier',
			bottomKind: null
		});
		expect(inB.ok).toBe(true);
	});

	it('nur die Bereichsverwaltung richtet ein (Datenbank lehnt sonst ab)', async () => {
		await expect(
			L.createBlock(who(P.transportA), A, {
				label: 'X',
				site: '',
				scheme: { ...reihe, rows: 1, prefix: 'X' },
				capacityHalves: 2,
				slotKind: 'carrier',
				bottomKind: null
			})
		).rejects.toThrow();
		await expect(
			L.createCarrierType(who(P.leserA), A, {
				name: 'Typ X',
				sizeHalves: 2,
				outerDims: '',
				innerDims: '',
				maxLoadKg: null
			})
		).rejects.toThrow();
	});

	it('Fläche mit Feldern; Umbenennen behält den alten Namen als Suchbegriff', async () => {
		const r = await L.createSurface(who(P.verwaltungA), A, {
			label: 'Fläche 1',
			site: '',
			fields: ['Feld 1', 'Feld 2', 'Feld 2'],
			capacityHalves: 2,
			slotKind: 'parts'
		});
		expect(r).toMatchObject({ ok: false, errors: { fields: expect.stringContaining('doppelt') } });
		const ok = await L.createSurface(who(P.verwaltungA), A, {
			label: 'Fläche 1',
			site: '',
			fields: ['Feld 1', 'Feld 2'],
			capacityHalves: 2,
			slotKind: 'parts'
		});
		expect(ok.ok).toBe(true);
		surfaceId = (ok as { id: string }).id;
		const id = await slotId('feld 1');
		const rn = await L.renameField(who(P.verwaltungA), A, id, 'Feld 3');
		expect(rn.ok).toBe(true);
		const hits = await L.lookup(P.leserA, A, 'Feld 1');
		expect(hits).toEqual([
			expect.objectContaining({ id, label: 'Feld 3', info: expect.stringContaining('Feld 1') })
		]);
		expect((await L.renameField(who(P.verwaltungA), A, id, 'Feld 2')).ok).toBe(false);
		expect((await L.renameField(who(P.verwaltungA), A, await slotId('07 B 03'), 'Neu')).ok).toBe(
			false
		);
	});

	it('Suche unabhängig von Schreibweise', async () => {
		for (const q of ['07 B 03', '7b3', '7-B-3']) {
			expect((await L.lookup(P.leserA, A, q))[0]).toMatchObject({ kind: 'slot', label: '07 B 03' });
		}
		expect(await L.lookup(P.verwaltungB, A, '07 B 03')).toEqual([]);
	});

	it('Trägertypen und Serien', async () => {
		expect(
			(
				await L.createCarrierType(who(P.verwaltungA), A, {
					name: 'Behälter groß',
					sizeHalves: 2,
					outerDims: '',
					innerDims: '',
					maxLoadKg: 4000
				})
			).ok
		).toBe(true);
		expect(
			(
				await L.createCarrierType(who(P.verwaltungA), A, {
					name: 'Behälter halb',
					sizeHalves: 1,
					outerDims: '',
					innerDims: '',
					maxLoadKg: 2000
				})
			).ok
		).toBe(true);
		expect(
			(
				await L.createCarrierType(who(P.verwaltungA), A, {
					name: 'Sondermaß',
					sizeHalves: 2,
					outerDims: '',
					innerDims: '',
					maxLoadKg: 4000
				})
			).ok
		).toBe(true);
		expect(
			(
				await L.createCarrierType(who(P.verwaltungA), A, {
					name: 'behälter GROß',
					sizeHalves: 2,
					outerDims: '',
					innerDims: '',
					maxLoadKg: null
				})
			).ok
		).toBe(false);
		expect(
			await L.createCarrierSeries(who(P.verwaltungA), A, {
				typeId: await typeId('Behälter groß'),
				prefix: 'WG-',
				from: 1,
				to: 10,
				digits: 4
			})
		).toMatchObject({ ok: true, count: 10 });
		expect(
			await L.createCarrierSeries(who(P.verwaltungA), A, {
				typeId: await typeId('Behälter halb'),
				prefix: 'WH-',
				from: 1,
				to: 4,
				digits: 4
			})
		).toMatchObject({ ok: true, count: 4 });
		expect(
			await L.createCarrierSeries(who(P.verwaltungA), A, {
				typeId: await typeId('Sondermaß'),
				prefix: 'WS-',
				from: 1,
				to: 1,
				digits: 2
			})
		).toMatchObject({ ok: true });
		expect(
			(
				await L.createCarrierSeries(who(P.verwaltungA), A, {
					typeId: await typeId('Behälter groß'),
					prefix: 'WG-',
					from: 10,
					to: 11,
					digits: 4
				})
			).ok
		).toBe(false);
		expect(
			(
				await L.createCarrierSeries(who(P.verwaltungA), A, {
					typeId: await typeId('Behälter groß'),
					prefix: '<x>',
					from: 1,
					to: 2,
					digits: 2
				})
			).ok
		).toBe(false);
	});

	it('Träger nur über die Nummer finden (0.59.1)', async () => {
		const codes = (hits: { label: string }[]) => hits.map((h) => h.label).sort();
		expect(codes(await L.lookup(P.leserA, A, '10'))).toEqual(['WG-0010']);
		expect(codes(await L.lookup(P.leserA, A, '0003'))).toEqual(['WG-0003', 'WH-0003']);
		expect(codes(await L.lookup(P.leserA, A, '1'))).toEqual(['WG-0001', 'WH-0001', 'WS-01']);
		expect(await L.lookup(P.leserA, A, '999')).toEqual([]);
		// ganze Kennung weiter genau
		expect(codes(await L.lookup(P.leserA, A, 'wg 1'))).toEqual(['WG-0001']);
		// Liste: Anfang der Nummer hinter der Vorsilbe
		const liste = async (q: string) =>
			(await L.listCarriers(P.leserA, A, { q })).map((c) => c.code).sort();
		expect(await liste('1')).toEqual(['WG-0001', 'WG-0010', 'WH-0001', 'WS-01']);
		expect(await liste('001')).toEqual(['WG-0001', 'WG-0010', 'WH-0001', 'WS-01']);
		expect(await liste('WG-001')).toEqual(['WG-0001', 'WG-0010']);
		// fremder Bereich: nichts
		expect(await L.lookup(P.verwaltungB, A, '1')).toEqual([]);
	});

	it('Einlagern: Fassung, Rückfrage bei Überbelegung, halbe Träger', async () => {
		const f = await slotId('07 B 03');
		expect(
			await L.storeCarrier(who(P.transportA), A, { carrierCode: 'wg 1', slotId: f, confirm: false })
		).toEqual({ ok: true, label: 'WG-0001 → 07 B 03' });
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WG-0002',
				slotId: f,
				confirm: false
			})
		).toMatchObject({ ok: false, reason: 'confirm' });
		const h = await slotId('07 B 04');
		expect(
			(
				await L.storeCarrier(who(P.transportA), A, {
					carrierCode: 'WH-0001',
					slotId: h,
					confirm: false
				})
			).ok
		).toBe(true);
		expect(
			(
				await L.storeCarrier(who(P.transportA), A, {
					carrierCode: 'WH-0002',
					slotId: h,
					confirm: false
				})
			).ok
		).toBe(true);
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WH-0003',
				slotId: h,
				confirm: false
			})
		).toMatchObject({ reason: 'confirm' });
		expect(
			(
				await L.storeCarrier(who(P.transportA), A, {
					carrierCode: 'WH-0003',
					slotId: h,
					confirm: true
				})
			).ok
		).toBe(true);
		const s = await L.getSlot(P.leserA, A, h);
		expect(s?.moves[0]).toMatchObject({
			code: 'WH-0003',
			note: 'überbelegt nach Rückfrage',
			person: 'Max Muster'
		});
	});

	it('Ablehnungen: gesperrt, nur Teile, nicht zulässiger Typ, fremder Bereich', async () => {
		const f = await slotId('08 B 01');
		expect((await L.updateSlots(who(P.verwaltungA), A, [f], { slotKind: 'locked' })).ok).toBe(true);
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WG-0003',
				slotId: f,
				confirm: true
			})
		).toMatchObject({ reason: 'error', message: expect.stringContaining('gesperrt') });
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WG-0003',
				slotId: await slotId('Feld 2'),
				confirm: true
			})
		).toMatchObject({ reason: 'error', message: expect.stringContaining('nicht für Träger') });
		const g = await slotId('08 B 02');
		expect(
			(
				await L.updateSlots(who(P.verwaltungA), A, [g], {
					allowedTypeIds: [await typeId('Sondermaß')]
				})
			).ok
		).toBe(true);
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WG-0003',
				slotId: g,
				confirm: true
			})
		).toMatchObject({ reason: 'error', message: expect.stringContaining('nicht zulässig') });
		expect(
			(
				await L.storeCarrier(who(P.transportA), A, {
					carrierCode: 'WS-01',
					slotId: g,
					confirm: false
				})
			).ok
		).toBe(true);
		const inB = (await L.lookup(P.verwaltungB, B, '01 A 01'))[0].id;
		expect(
			await L.storeCarrier(who(P.transportA), A, {
				carrierCode: 'WG-0004',
				slotId: inB,
				confirm: true
			})
		).toMatchObject({ ok: false });
	});

	it('Nur lesen: einlagern scheitert an der Datenbank, nichts ändert sich', async () => {
		const r = await L.storeCarrier(who(P.leserA), A, {
			carrierCode: 'WG-0005',
			slotId: await slotId('09 A 01'),
			confirm: true
		});
		expect(r.ok).toBe(false);
		expect((await L.listCarriers(P.verwaltungA, A, { q: 'WG-0005' }))[0].slotId).toBeNull();
		const c = (await L.listCarriers(P.verwaltungA, A, { q: 'WG-0005' }))[0];
		expect(await L.setReady(who(P.leserA), A, c.id, true)).toBe(false);
	});

	it('Fach mit Trägern lässt sich nicht sperren oder auf „lose Teile“ stellen', async () => {
		const f = await slotId('07 B 03');
		expect((await L.updateSlots(who(P.verwaltungA), A, [f], { slotKind: 'parts' })).ok).toBe(false);
		expect((await L.updateSlots(who(P.verwaltungA), A, [f], { active: false })).ok).toBe(false);
		expect((await L.updateSlots(who(P.verwaltungA), A, [f], { capacityHalves: 4 })).ok).toBe(true);
	});

	it('zwei gleichzeitige Buchungen überschreiten die Fassung nicht ohne Rückfrage', async () => {
		const f = await slotId('10 C 05');
		const [a, b] = await Promise.all([
			L.storeCarrier(who(P.transportA), A, { carrierCode: 'WG-0006', slotId: f, confirm: false }),
			L.storeCarrier(who(P.transportA), A, { carrierCode: 'WG-0007', slotId: f, confirm: false })
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
	});

	it('Auslagern und Auslastung', async () => {
		const c = (await L.listCarriers(P.leserA, A, { q: 'WG-0001' }))[0];
		expect((await L.removeCarrier(who(P.transportA), A, c.id, null)).ok).toBe(true);
		expect((await L.removeCarrier(who(P.transportA), A, c.id, null)).ok).toBe(false);
		expect(await L.setReady(who(P.transportA), A, c.id, true)).toBe(true);
		const { total, summaries } = await L.listStorage(P.leserA, A);
		const block = summaries.find((x) => x.id === blockId)!;
		expect(block.slots).toBe(216);
		expect(block.levels.map((l) => l.level)).toEqual([3, 2, 1]);
		expect(total.locked).toBe(2);
		expect(total.parts).toBe(4);
		expect(total.total).toBe(216 * 2 + 4 + 2);
		const stats = await L.carrierStats(P.leserA, A);
		expect(stats.find((t) => t.name === 'Behälter groß')).toMatchObject({ total: 10, ready: 1 });
		expect(stats.find((t) => t.name === 'Sondermaß')!.fits).toBeGreaterThan(0);
		expect(surfaceId).toBeTruthy();
	});

	it('Nachprüfung: Schema mit gleichen Suchschlüsseln wird abgelehnt', async () => {
		const r = await L.createBlock(who(P.verwaltungA), A, {
			label: 'Kollision',
			site: '',
			scheme: {
				rows: 11,
				levels: 1,
				places: 11,
				steps: [
					{ part: 'row', style: 'number', digits: 2 },
					{ part: 'place', style: 'number', digits: 1 }
				],
				separator: '',
				prefix: 'K',
				levelFromBottom: true
			},
			capacityHalves: 2,
			slotKind: 'carrier',
			bottomKind: null
		});
		expect(r).toMatchObject({
			ok: false,
			errors: { scheme: expect.stringContaining('beim Scannen nicht von') }
		});
	});

	it('Nachprüfung: gleichzeitige Flächen mit gleichem Feld – eine gewinnt, kein Fehler 500', async () => {
		const results = await Promise.all(
			[1, 2, 3].map((i) =>
				L.createSurface(who(P.verwaltungA), A, {
					label: `Par ${i}`,
					site: '',
					fields: ['Doppel 1'],
					capacityHalves: 2,
					slotKind: 'parts'
				})
			)
		);
		expect(results.filter((r) => r.ok)).toHaveLength(1);
		const series = await Promise.all(
			[1, 2].map(async () =>
				L.createCarrierSeries(who(P.verwaltungA), A, {
					typeId: await typeId('Behälter halb'),
					prefix: 'PX',
					from: 1,
					to: 50,
					digits: 4
				})
			)
		);
		expect(series.filter((r) => r.ok)).toHaveLength(1);
	});

	it('Nachprüfung: Fassung nicht unter Belegung, keine Typen ausschließen, die im Fach stehen', async () => {
		const f = await slotId('07 B 04');
		expect(await L.updateSlots(who(P.verwaltungA), A, [f], { capacityHalves: 1 })).toMatchObject({
			ok: false,
			errors: { auswahl: expect.stringContaining('zu voll') }
		});
		expect(
			await L.updateSlots(who(P.verwaltungA), A, [f], {
				allowedTypeIds: [await typeId('Behälter groß')]
			})
		).toMatchObject({ ok: false, errors: { auswahl: expect.stringContaining('anderen Typs') } });
	});

	it('Nachprüfung: Feld darf seinen eigenen früheren Namen zurückbekommen, nicht den eines anderen', async () => {
		const id = (await L.lookup(P.verwaltungA, A, 'Feld 3'))[0].id;
		expect((await L.renameField(who(P.verwaltungA), A, id, 'Feld 1')).ok).toBe(true);
		const andere = (await L.lookup(P.verwaltungA, A, 'Feld 2'))[0].id;
		expect((await L.renameField(who(P.verwaltungA), A, andere, 'Feld 3')).ok).toBe(false);
	});

	it('Nachprüfung: Datenbank verhindert Bereichswechsel, Ändern der Kennung, Löschen und fremde Fächer im Verlauf', async () => {
		const denied = (q: ReturnType<typeof sql>, person = P.transportA) =>
			dbm
				.scoped(person, (tx) => tx.execute(q))
				.then(
					() => null,
					(e: Error & { cause?: Error }) => `${e.message} ${e.cause?.message}`
				);
		expect(await denied(sql`update carrier set area_id = ${B} where code = 'WG-0003'`)).toMatch(
			/permission denied/
		);
		expect(
			await denied(sql`update carrier set code = 'X', search_key = 'X' where code = 'WG-0003'`)
		).toMatch(/permission denied/);
		expect(await denied(sql`update location set area_id = ${B}`, P.verwaltungA)).toMatch(
			/permission denied/
		);
		expect(await denied(sql`delete from location where kind = 'slot'`, P.verwaltungA)).toMatch(
			/permission denied/
		);
		expect(await denied(sql`delete from carrier_type`, P.verwaltungA)).toMatch(/permission denied/);
		const fremd = (await L.lookup(P.verwaltungB, B, '01 A 01'))[0].id;
		expect(
			await denied(sql`insert into carrier_movement (area_id, carrier_id, from_slot_id, person_id)
				select area_id, id, ${fremd}, ${P.transportA} from carrier where code = 'WG-0004'`)
		).toMatch(/violates foreign key|permission denied|row-level security/);
	});

	it('Nachprüfung: abgeschalteter Bereich ist auch in der Datenbank nicht lesbar', async () => {
		await dbm.db.execute(sql`update area set active = false where id = ${A}`);
		try {
			expect(await L.lookup(P.verwaltungA, A, '07 B 03')).toEqual([]);
			expect((await L.listStorage(P.verwaltungA, A)).summaries).toEqual([]);
		} finally {
			await dbm.db.execute(sql`update area set active = true where id = ${A}`);
		}
	});

	it('Verlauf lässt sich mit der App-Rolle nicht ändern oder löschen', async () => {
		const err = await dbm
			.scoped(P.verwaltungA, (tx) => tx.execute(sql`delete from carrier_movement`))
			.then(
				() => null,
				(e: Error & { cause?: Error }) => `${e.message} ${e.cause?.message}`
			);
		expect(err).toMatch(/permission denied/);
	});

	it('Übersicht: Inhalt der Flächen, Träger im Lager, Ort-Filter; nur im eigenen Bereich', async () => {
		const { db } = dbm;
		const feld = (
			await db.execute<{ id: string }>(
				sql`select id from location where parent_id = ${surfaceId} order by sort limit 1`
			)
		)[0].id;
		const typ = (
			await db.execute<{ id: string }>(
				sql`insert into item_type (area_id, name, code_prefix) values (${A}, 'Übersicht', 'UE') returning id`
			)
		)[0].id;
		await db.execute(sql`
			insert into item (area_id, item_type_id, code, search_key, title, slot_id) values
				(${A}, ${typ}, 'UE-1', 'UE1', 'Eins', ${feld}),
				(${A}, ${typ}, 'UE-2', 'UE2', 'Zwei', ${feld})`);
		await db.execute(sql`
			insert into item (area_id, item_type_id, code, search_key, title, slot_id, status) values
				(${A}, ${typ}, 'UE-3', 'UE3', 'Ausgesondert', ${feld}, 'retired')`);
		const menge = (
			await db.execute<{ id: string }>(
				sql`insert into stock_item (area_id, item_type_id, code, search_key, title, unit, min_qty)
					values (${A}, ${typ}, 'UE-M', 'UEM', 'Schrauben', 'Stück', 50) returning id`
			)
		)[0].id;
		const vorrat = (
			await db.execute<{ id: string }>(
				sql`update location set slot_kind = 'stock' where id = (select id from location where parent_id = ${surfaceId} order by sort offset 1 limit 1) returning id`
			)
		)[0].id;
		await db.execute(
			sql`insert into stock_level (area_id, stock_item_id, slot_id, qty) values (${A}, ${menge}, ${vorrat}, 10)`
		);
		// Inhalt eines Fachs für die Seitenleiste der Regalansicht
		const [traeger] = await db.execute<{ id: string; slot_id: string }>(
			sql`select id, slot_id from carrier where area_id = ${A} and active and slot_id is not null order by code limit 1`
		);
		await db.execute(sql`
			insert into item (area_id, item_type_id, code, search_key, title, carrier_id, status) values
				(${A}, ${typ}, 'UE-4', 'UE4', 'Vier', ${traeger.id}, 'stock'),
				(${A}, ${typ}, 'UE-5', 'UE5', 'Ausgesondert', ${traeger.id}, 'retired')`);
		expect(await L.slotContents(P.leserA, A, traeger.slot_id, [traeger.id])).toEqual({
			jeTraeger: { [traeger.id]: 1 },
			listen: { [traeger.id]: [{ id: expect.any(String), code: 'UE-4', title: 'Vier' }] },
			teile: 0,
			mengen: 0
		});
		// Träger, der nicht in diesem Fach steht, zählt nicht; ausgesonderte lose nicht
		expect(await L.slotContents(P.leserA, A, feld, [traeger.id])).toEqual({
			jeTraeger: {},
			listen: { lose: [expect.any(Object), expect.any(Object)] },
			teile: 2,
			mengen: 0
		});
		// höchstens MAX_LISTED je Träger, die Zahl bleibt vollständig
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, carrier_id)
			select ${A}, ${typ}, 'UL-' || n, 'UL' || n, 'Viele', ${traeger.id} from generate_series(100, 139) n`);
		const viele = await L.slotContents(P.leserA, A, traeger.slot_id, [traeger.id]);
		expect(viele.jeTraeger[traeger.id]).toBe(41);
		expect(viele.listen[traeger.id]).toHaveLength(L.MAX_LISTED);
		await db.execute(sql`delete from item where code like 'UL-1%'`);
		expect((await L.slotContents(P.leserA, A, vorrat, [])).mengen).toBe(1);
		// Bestand 0 zählt nicht
		await db.execute(sql`update stock_level set qty = 0 where slot_id = ${vorrat}`);
		expect((await L.slotContents(P.leserA, A, vorrat, [])).mengen).toBe(0);
		await db.execute(sql`update stock_level set qty = 10 where slot_id = ${vorrat}`);
		// fremder Bereich: nichts, auch mit fremden Kennungen
		expect(await L.slotContents(P.verwaltungB, A, feld, [traeger.id])).toEqual({
			jeTraeger: {},
			listen: {},
			teile: 0,
			mengen: 0
		});
		expect(await L.slotContents(P.leserA, A, 'kein-uuid', ['x'])).toEqual({
			jeTraeger: {},
			listen: {},
			teile: 0,
			mengen: 0
		});
		// Detailseiten: lose Teile im Fach und „Darauf“ am Träger – ohne Ausgesonderte, nur im eigenen Bereich
		expect((await L.itemsInSlot(P.leserA, A, feld)).map((i) => i.code)).toEqual(['UE-1', 'UE-2']);
		expect(await L.itemsInSlot(P.verwaltungB, A, feld)).toEqual([]);
		expect(await L.itemsInSlot(P.verwaltungB, B, feld)).toEqual([]);
		expect(await L.itemsInSlot(P.leserA, A, 'kein-uuid')).toEqual([]);
		const mitDarauf = await L.getCarrier(P.leserA, A, traeger.id);
		expect(mitDarauf!.darauf.map((i) => i.code)).toContain('UE-4');
		expect(mitDarauf!.darauf.map((i) => i.code)).not.toContain('UE-5');
		expect(mitDarauf!.carrier.lagerort).not.toBeNull();
		// Liste zählt die Teile auf dem Träger
		const inListe = (await L.listCarriers(P.leserA, A, {})).find((c) => c.id === traeger.id);
		expect(inListe!.teile).toBe(mitDarauf!.darauf.length);
		expect(inListe!.teile).toBeGreaterThan(0);
		expect(await L.getCarrier(P.verwaltungB, A, traeger.id)).toBeNull();
		expect(await L.getCarrier(P.verwaltungB, B, traeger.id)).toBeNull();
		const u = await L.storageOverview(P.leserA, A);
		expect(u.inhalt[surfaceId]).toEqual({ teile: 2, mengen: 1, unterMin: 1 });
		expect(u.imLager).toBeGreaterThanOrEqual(0);
		// fremder Bereich sieht nichts aus Bereich A
		const fremd = await L.storageOverview(P.verwaltungB, A);
		expect(fremd).toEqual({ inhalt: {}, imLager: 0, unterwegs: 0 });
		// Ort-Filter außerhalb: nur Träger dieses Orts
		await db.execute(
			sql`update carrier set slot_id = null, outside_note = 'Ort Ü' where area_id = ${A} and code = (select min(code) from carrier where area_id = ${A} and active)`
		);
		const amOrt = await L.listCarriers(P.leserA, A, { where: 'outside', ort: 'Ort Ü' });
		expect(amOrt).toHaveLength(1);
		expect(amOrt[0].outsideNote).toBe('Ort Ü');
		const ohne = await L.listCarriers(P.leserA, A, { where: 'outside', ort: null });
		expect(ohne.every((c) => c.outsideNote === null)).toBe(true);
		// bereitgemeldete zählen wie in der Übersicht nicht zum Ort
		await db.execute(
			sql`update carrier set ready = true where area_id = ${A} and outside_note = 'Ort Ü'`
		);
		expect(await L.listCarriers(P.leserA, A, { where: 'outside', ort: 'Ort Ü' })).toHaveLength(0);
		// eigener Zustand „bereit“, Zahlen je Zustand passen zu den Listen
		const bereit = await L.listCarriers(P.leserA, A, { where: 'ready' });
		expect(bereit.map((c) => c.outsideNote)).toContain('Ort Ü');
		expect(bereit.every((c) => c.ready && c.slotId === null)).toBe(true);
		const z = await L.countCarriers(P.leserA, A, {});
		expect(z.bereit).toBe(bereit.length);
		expect(z.aussen).toBe((await L.listCarriers(P.leserA, A, { where: 'outside' })).length);
		expect(z.lager).toBe((await L.listCarriers(P.leserA, A, { where: 'store' })).length);
		expect(z.alle).toBe(z.lager + z.aussen + z.bereit);
		// Typ-Filter
		const einer = (await L.listCarriers(P.leserA, A, {}))[0];
		const [{ typ: typId }] = await db.execute<{ typ: string }>(
			sql`select carrier_type_id as typ from carrier where id = ${einer.id}`
		);
		const nachTyp = await L.listCarriers(P.leserA, A, { typeId: typId });
		expect(nachTyp.every((c) => c.type === einer.type)).toBe(true);
		expect((await L.countCarriers(P.leserA, A, { typeId: typId })).alle).toBe(nachTyp.length);
		// Zahl der Teile je Träger, fremder Bereich sieht nichts
		expect(nachTyp.every((c) => typeof c.teile === 'number')).toBe(true);
		expect(await L.countCarriers(P.verwaltungB, A, {})).toEqual({
			alle: 0,
			lager: 0,
			aussen: 0,
			bereit: 0
		});
		// Adresse → Filter
		const f = L.carrierFilterFromParams(new URLSearchParams(`wo=bereit&typ=${typId}&q=WG`));
		expect(f).toMatchObject({ where: 'ready', typeId: typId, q: 'WG', gueltig: true });
		expect(L.carrierFilterFromParams(new URLSearchParams('ort=X&wo=lager')).where).toBe('outside');
		expect(L.carrierFilterFromParams(new URLSearchParams('ohneort=1')).ort).toBeNull();
		// Steuerzeichen werden entfernt (sonst lehnt die Datenbank den Wert ab)
		const nul = L.carrierFilterFromParams(new URLSearchParams('ort=%00'));
		expect(nul.ort).toBeUndefined();
		expect(await L.listCarriers(P.leserA, A, nul)).toBeInstanceOf(Array);
		const bidi = L.carrierFilterFromParams(new URLSearchParams('ort=Ort%E2%80%AE%00%C3%9C'));
		expect(bidi.ort).toBe('Ort Ü');
		expect(await L.listCarriers(P.leserA, A, bidi)).toBeInstanceOf(Array);
		expect(L.carrierFilterFromParams(new URLSearchParams('typ=kein-uuid')).typeId).toBeUndefined();
		expect(L.carrierFilterFromParams(new URLSearchParams("q='%3B--")).gueltig).toBe(false);
	});
});
