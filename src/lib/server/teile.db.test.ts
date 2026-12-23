/** Teile, Fotos und Mengenartikel mit echter Datenbank: Kennung, Ort, Verlauf, Rechte, Bereichstrennung. */
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ItemInput } from './teile.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	bearbeiten: '00000000-0000-4000-8000-0000000000c1',
	transport: '00000000-0000-4000-8000-0000000000c2',
	leser: '00000000-0000-4000-8000-0000000000c3',
	fremd: '00000000-0000-4000-8000-0000000000c4'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const TYP_B = '00000000-0000-4000-8000-0000000000d2';
const MAT = '00000000-0000-4000-8000-0000000000e1';
const TAG = '00000000-0000-4000-8000-0000000000e2';
const TAG_B = '00000000-0000-4000-8000-0000000000e3';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

function input(
	over: Partial<ItemInput> = {},
	attrs: Record<string, string> = { [MAT]: 'Holz' }
): ItemInput {
	return {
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
		attr: (id) => attrs[id] ?? '',
		...over
	};
}

describe.skipIf(!url)('Teile', () => {
	let T: typeof import('./teile.ts');
	let M: typeof import('./mengen.ts');
	let L: typeof import('./lager.ts');
	let dbm: typeof import('./db/index.ts');
	let feldTeile = '';
	let feldTraeger = '';
	let feldMengen = '';
	let traeger = '';
	let itemId = '';

	beforeAll(async () => {
		process.env.FILES_DIR = await mkdtemp(join(tmpdir(), 'bestand-files-'));
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('teile');
		T = await import('./teile.ts');
		M = await import('./mengen.ts');
		L = await import('./lager.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name, profiles) values (${A}, 'bereich-a', 'Bereich A', '{carrier}'), (${B}, 'bereich-b', 'Bereich B', '{carrier}')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.bearbeiten}, 'b@example.com', 'Ina Beispiel', 'entra'),
				(${P.transport}, 't@example.com', 'Max Muster', 'entra'),
				(${P.leser}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.bearbeiten}, ${A}, 'bearbeiten', 'g1'),
				(${P.transport}, ${A}, 'transport', 'g2'),
				(${P.leser}, ${A}, 'lesen', 'g3'),
				(${P.fremd}, ${B}, 'verwaltung', 'g4')`);
		await db.execute(sql`
			insert into item_type (id, area_id, name, size_kind, code_prefix, code_separator, code_digits) values
				(${TYP}, ${A}, 'Teil', 'head', 'TL', '-', 4),
				(${TYP_B}, ${B}, 'Teil B', 'none', 'TB', '-', 4)`);
		await db.execute(sql`insert into attribute_def (id, area_id, name, type, choices, required) values
			(${MAT}, ${A}, 'Material', 'select', '[{"label":"Holz"},{"label":"Metall"}]', true)`);
		await db.execute(sql`insert into catalog_entry (id, area_id, catalog, label) values
			(${TAG}, ${A}, 'tag', 'Tag 1'), (${TAG_B}, ${B}, 'tag', 'Tag B')`);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			('00000000-0000-4000-8000-0000000000f1', ${A}, 'surface', 'Fläche 1', 'FLÄCHE1')`);
		await db.execute(sql`
			insert into location (area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind) values
				(${A}, 'slot', '00000000-0000-4000-8000-0000000000f1', 'Feld 1', 'FELD1', 1, 2, 'parts'),
				(${A}, 'slot', '00000000-0000-4000-8000-0000000000f1', 'Feld 2', 'FELD2', 2, 2, 'carrier'),
				(${A}, 'slot', '00000000-0000-4000-8000-0000000000f1', 'Feld 3', 'FELD3', 3, 2, 'stock')`);
		const rows = (await db.execute(
			sql`select id, label from location where kind = 'slot' order by label`
		)) as unknown as {
			id: string;
			label: string;
		}[];
		[feldTeile, feldTraeger, feldMengen] = rows.map((r) => r.id);
		await db.execute(sql`insert into carrier_type (id, area_id, name, size_halves) values
			('00000000-0000-4000-8000-0000000000f2', ${A}, 'Wagen', 2)`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id) values
			(${A}, 'WG-0001', 'WG1', '00000000-0000-4000-8000-0000000000f2')`);
		traeger = ((await db.execute(sql`select id from carrier`)) as unknown as { id: string }[])[0]
			.id;
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Kennung fortlaufend aus der Art; Ort Träger oder Fach für lose Teile', async () => {
		const a = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'',
			input({ place: 'wg 1', size: '57', tagIds: [TAG] })
		);
		expect(a).toMatchObject({ ok: true, code: 'TL-0001' });
		itemId = (a as { id: string }).id;
		const b = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'',
			input({ title: 'Teil zwei', place: 'feld 1' })
		);
		expect(b).toMatchObject({ ok: true, code: 'TL-0002' });
		const c = await T.createItem(who(P.bearbeiten), A, TYP, '', input({ place: 'Feld 2' }));
		expect(c).toMatchObject({
			ok: false,
			errors: { place: expect.stringContaining('keine losen Teile') }
		});
		const d = await T.createItem(who(P.bearbeiten), A, TYP, '', input({}, {}));
		expect(d.ok).toBe(false);
		const e = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'ALT-17',
			input({ title: 'Mit Etikett' })
		);
		expect(e).toMatchObject({ ok: true, code: 'ALT-17' });
		const dup = await T.createItem(who(P.bearbeiten), A, TYP, 'alt 17', input());
		expect(dup.ok).toBe(false);
		const clash = await T.createItem(who(P.bearbeiten), A, TYP, 'WG-0001', input());
		expect(clash.ok).toBe(false);
		const list = await T.listItems(P.leser, A, { q: 'wg-0001' });
		expect(list.rows.map((r) => r.code)).toEqual(['TL-0001']);
		expect((await T.listItems(P.leser, A, { size: '58' })).rows.map((r) => r.code)).toEqual([
			'TL-0001'
		]);
		expect((await T.listItems(P.leser, A, { attr: { id: MAT, value: 'Holz' } })).total).toBe(3);
	});

	it('0.49.0: Zahlen je Status, Reparatur-Filter, Sortierung, Ort mit IDs', async () => {
		const r = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'',
			input({ title: 'Aaa kaputt', condition: 'broken' })
		);
		expect(r.ok).toBe(true);
		const z = await T.countItems(P.leser, A, {});
		const alle = await T.listItems(P.leser, A, { status: 'all' }, 500);
		expect(z.alle).toBe(alle.total);
		expect(z.aktiv).toBe((await T.listItems(P.leser, A, {}, 500)).total);
		expect(z.stock + z.out + z.retired).toBe(z.alle);
		// Zahlen folgen den anderen Filtern, nicht dem Status
		expect((await T.countItems(P.leser, A, { status: 'retired' })).alle).toBe(z.alle);
		const rep = await T.listItems(P.leser, A, { repair: true }, 500);
		expect(rep.total).toBe(z.reparatur);
		expect(rep.rows.every((x) => x.condition === 'repair' || x.condition === 'broken')).toBe(true);
		expect(rep.rows.some((x) => x.title === 'Aaa kaputt')).toBe(true);
		// Sortierung
		const name = (await T.listItems(P.leser, A, {}, 500, 'name')).rows.map((x) => x.title);
		expect(name).toEqual(
			[...name].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
		);
		const neu = await T.listItems(P.leser, A, {}, 500, 'geaendert');
		expect(neu.rows[0].title).toBe('Aaa kaputt');
		// Ort mit IDs für die Links
		const tl1 = (await T.listItems(P.leser, A, { q: 'TL-0001' })).rows[0];
		expect(tl1.carrierId).toBeTruthy();
		// fremder Bereich: keine Zahlen
		expect(await T.countItems(P.fremd, A, {})).toMatchObject({ alle: 0, reparatur: 0 });
		// Filter aus der Adresse
		expect(T.filterFromParams(new URLSearchParams('zustand=reparatur')).repair).toBe(true);
		expect(T.filterFromParams(new URLSearchParams('zustand=x')).repair).toBe(false);
		expect(T.sortFromParams(new URLSearchParams('sort=drop table'))).toBe('kennung');
		expect(T.sortFromParams(new URLSearchParams('sort=name'))).toBe('name');
	});

	it('0.52.0: Formularkontext zählt Schlagworte je Bereich (ohne ausgesonderte)', async () => {
		const ctx = await T.formContext(P.leser, A);
		const tag = ctx.tags.find((t) => t.id === TAG)!;
		const [{ n }] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from item where area_id = ${A} and ${TAG}::uuid = any(tag_ids) and status <> 'retired'`
		);
		expect(n).toBeGreaterThan(0);
		expect(tag.uses).toBe(n);
		// fremder Bereich: eigenes Schlagwort, nicht mitgezählt
		const ctxB = await T.formContext(P.fremd, B);
		expect(ctxB.tags.find((t) => t.id === TAG)).toBeUndefined();
		expect(ctxB.tags.find((t) => t.id === TAG_B)?.uses ?? 0).toBe(0);
	});

	it('Rechte: Nur lesen und Transport erfassen nicht; fremder Bereich sieht nichts', async () => {
		await expect(T.createItem(who(P.leser), A, TYP, '', input())).rejects.toThrow();
		await expect(T.createItem(who(P.transport), A, TYP, '', input())).rejects.toThrow();
		expect((await T.listItems(P.fremd, A, {})).total).toBe(0);
		expect(await T.getItem(P.fremd, A, itemId)).toBeNull();
		// Art aus Bereich B über Bereich A
		const x = await T.createItem(who(P.bearbeiten), A, TYP_B, '', input());
		expect(x.ok).toBe(false);
	});

	it('Ändern: Ortswechsel und Status im Verlauf; fremde Tags abgelehnt', async () => {
		const r = await T.updateItem(
			who(P.bearbeiten),
			A,
			itemId,
			input({ place: 'Feld 1', status: 'out', size: '57' })
		);
		expect(r.ok).toBe(true);
		const d = await T.getItem(P.leser, A, itemId);
		expect(d!.slotLabel).toBe('Feld 1');
		expect(d!.events.map((e) => e.kind)).toEqual(['edited', 'status', 'moved', 'created']);
		expect(d!.events[2]).toMatchObject({ from: 'WG-0001', to: 'Feld 1', person: 'Ina Beispiel' });
		const bad = await T.updateItem(who(P.bearbeiten), A, itemId, input({ tagIds: [TAG_B] }));
		expect(bad.ok).toBe(false);
		const fremd = await T.updateItem(who(P.fremd), B, itemId, input());
		expect(fremd.ok).toBe(false);
	});

	it('Datenbank: Bereichswechsel, Kennung, Nummer und Verlauf sind geschützt', async () => {
		const { scoped } = dbm;
		const fail = (personId: string, q: ReturnType<typeof sql>) =>
			expect(scoped(personId, (tx) => tx.execute(q))).rejects.toThrow();
		await fail(P.bearbeiten, sql`update item set area_id = ${B} where id = ${itemId}`);
		await fail(P.bearbeiten, sql`update item set code = 'X' where id = ${itemId}`);
		await fail(
			P.bearbeiten,
			sql`update item set tag_ids = array[${TAG_B}]::uuid[] where id = ${itemId}`
		);
		await fail(P.bearbeiten, sql`update item set slot_id = ${feldTraeger} where id = ${itemId}`);
		await fail(
			P.bearbeiten,
			sql`update item set carrier_id = ${traeger}, slot_id = ${feldTeile} where id = ${itemId}`
		);
		await fail(P.bearbeiten, sql`update item_type set next_number = 1`);
		await fail(P.bearbeiten, sql`delete from item`);
		await fail(P.bearbeiten, sql`update item_event set kind = 'edited'`);
		await fail(P.leser, sql`select bestand_next_number(${TYP})`);
		await fail(P.fremd, sql`select bestand_next_number(${TYP})`);
		await fail(
			P.bearbeiten,
			sql`insert into item_event (area_id, item_id, kind, person_id) values (${A}, ${itemId}, 'edited', ${P.leser})`
		);
		await fail(
			P.bearbeiten,
			sql`insert into file (area_id, mime, size, status) values (${A}, 'image/webp', 1, 'ready')`
		);
	});

	it('Fotos: Inhalt geprüft, Worker kodiert neu ohne Metadaten, Auslieferung nur im Bereich', async () => {
		const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
		expect((await T.addPhoto(who(P.bearbeiten), A, itemId, svg)).ok).toBe(false);
		// Nur lesen: das Teil ist zum Ändern nicht sichtbar (RLS), es entsteht nichts
		expect(
			(await T.addPhoto(who(P.leser), A, itemId, new Uint8Array([0xff, 0xd8, 0xff, 0]))).ok
		).toBe(false);
		const jpeg = await sharp({
			create: { width: 2400, height: 1200, channels: 3, background: '#808080' }
		})
			.withExif({ IFD0: { Copyright: 'Ina Beispiel', Artist: 'Ina Beispiel' } })
			.jpeg()
			.toBuffer();
		expect((await sharp(jpeg).metadata()).exif).toBeTruthy();
		expect((await T.addPhoto(who(P.bearbeiten), A, itemId, new Uint8Array(jpeg))).ok).toBe(true);
		const kaputt = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
		expect((await T.addPhoto(who(P.bearbeiten), A, itemId, kaputt)).ok).toBe(true);
		const { processPending, variantPath } = await import('../../../worker/bilder.ts');
		expect(await processPending()).toBe(2);
		const d = await T.getItem(P.leser, A, itemId);
		expect(d!.photos.map((p) => p.status)).toEqual(['ready', 'failed']);
		const ready = d!.photos[0];
		const f = await T.fileForServe(P.leser, ready.id);
		expect(f).not.toBeNull();
		const big = await readFile(variantPath(f!.sha256, 'gross'));
		const meta = await sharp(big).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(1600);
		expect(meta.exif).toBeUndefined();
		expect(big.includes(Buffer.from('Ina Beispiel'))).toBe(false);
		expect(await readdir(join(process.env.FILES_DIR!, 'incoming'))).toEqual([]);
		expect(await T.fileForServe(P.fremd, ready.id)).toBeNull();
		expect(await T.fileForServe(P.leser, d!.photos[1].id)).toBeNull();
		expect((await T.removePhoto(who(P.fremd), B, itemId, ready.id)).ok).toBe(false);
		expect((await T.removePhoto(who(P.bearbeiten), A, itemId, ready.id)).ok).toBe(true);
		expect(await T.fileForServe(P.leser, ready.id)).toBeNull();
	});

	it('Mengenartikel: Zu- und Abgang, nie unter 0, nur passende Fächer; Transport bucht, Nur lesen nicht', async () => {
		const s = await M.createStockItem(who(P.bearbeiten), A, {
			typeId: TYP,
			title: 'Schrauben',
			unit: 'Stück',
			min: '10'
		});
		expect(s.ok).toBe(true);
		const id = (s as { id: string }).id;
		const book = (
			w: string,
			over: Partial<{ place: string; qty: string; direction: 'in' | 'out' }>
		) =>
			M.bookStock(who(w), A, id, { place: 'Feld 3', qty: '5', direction: 'in', note: '', ...over });
		expect((await book(P.bearbeiten, { qty: '12' })).ok).toBe(true);
		expect((await book(P.transport, { qty: '5', direction: 'out' })).ok).toBe(true);
		expect(await book(P.bearbeiten, { qty: '8', direction: 'out' })).toMatchObject({ ok: false });
		expect(await book(P.bearbeiten, { place: 'Feld 2' })).toMatchObject({ ok: false });
		expect(await book(P.bearbeiten, { qty: '0' })).toMatchObject({ ok: false });
		await expect(book(P.leser, {})).rejects.toThrow();
		const d = await M.getStock(P.leser, A, id);
		expect(d!.levels).toEqual([{ slotId: feldMengen, slot: 'Feld 3', qty: 7 }]);
		expect(d!.events.map((e) => e.delta)).toEqual([-5, 12]);
		expect((await M.listStock(P.leser, A, ''))[0]).toMatchObject({
			total: 7,
			min: 10,
			faecher: 1,
			fach: 'Feld 3'
		});
		// Zahlen für die Chips, mit Suche; fremder Bereich sieht nichts
		expect(await M.countStock(P.leser, A, '')).toEqual({ alle: 1, unter: 1 });
		expect(await M.countStock(P.leser, A, 'Schrau')).toEqual({ alle: 1, unter: 1 });
		expect(await M.countStock(P.leser, A, 'nichts')).toEqual({ alle: 0, unter: 0 });
		expect(await M.countStock(P.fremd, A, '')).toEqual({ alle: 0, unter: 0 });
		expect(await M.listStock(P.leser, A, '', true)).toHaveLength(1);
		expect(await M.getStock(P.fremd, A, id)).toBeNull();
		await expect(
			dbm.scoped(P.bearbeiten, (tx) => tx.execute(sql`update stock_level set qty = -1`))
		).rejects.toThrow();
		expect((await L.lookup(P.leser, A, 'Feld 3'))[0].kind).toBe('slot');
	});

	it('Nachprüfung P1/P2: Kennungen im Bereich eindeutig, belegte Nummern übersprungen', async () => {
		// Kennung im Schema der Art wird abgelehnt
		const schema = await T.createItem(who(P.bearbeiten), A, TYP, 'TL-0900', input());
		expect(schema).toMatchObject({
			ok: false,
			errors: { code: expect.stringContaining('fortlaufende') }
		});
		// Fach- und Doppelgänger-Kennungen abgelehnt
		for (const k of ['Feld 2', 'ТL-0001', 'TL-٠٠٠١', 'a/../b']) {
			expect((await T.createItem(who(P.bearbeiten), A, TYP, k, input())).ok, k).toBe(false);
		}
		// eine belegte Nummer (direkt in der DB als Altbestand) wird übersprungen
		const { db } = dbm;
		const [{ next }] = (await db.execute(
			sql`select next_number as next from item_type where id = ${TYP}`
		)) as unknown as { next: number }[];
		const blocked = `TL-${String(next).padStart(4, '0')}`;
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title)
			values (${A}, ${TYP}, ${blocked}, ${'TL' + next}, 'Altbestand')`);
		const r = await T.createItem(who(P.bearbeiten), A, TYP, '', input());
		expect(r).toMatchObject({ ok: true, code: `TL-${String(next + 1).padStart(4, '0')}` });
		// Datenbank: gleiche Kennung als Mengenartikel, Träger oder Fach abgelehnt
		await expect(
			db.execute(sql`insert into stock_item (area_id, item_type_id, code, search_key, title)
				values (${A}, ${TYP}, 'X', ${'TL' + next}, 'Doppelt')`)
		).rejects.toThrow();
		await expect(
			db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id)
				values (${A}, 'X', 'TL1', '00000000-0000-4000-8000-0000000000f2')`)
		).rejects.toThrow();
		await expect(
			db.execute(sql`update location set search_key = 'TL1' where id = ${feldTeile}`)
		).rejects.toThrow();
	});

	it('Nachprüfung P3: zu großer Wert oder zu großes Gewicht ist ein Feldfehler', async () => {
		const w = await T.createItem(who(P.bearbeiten), A, TYP, '', input({ value: '99999999,99' }));
		expect(w).toMatchObject({ ok: false, errors: { value: expect.any(String) } });
		const g = await T.createItem(who(P.bearbeiten), A, TYP, '', input({ weight: '100000,001' }));
		expect(g).toMatchObject({ ok: false, errors: { weight: expect.any(String) } });
		const l = await T.createItem(who(P.bearbeiten), A, TYP, '', input({ origin: 'ZZ' }));
		expect(l).toMatchObject({ ok: false, errors: { origin: expect.any(String) } });
	});

	it('Nachprüfung P4: höchstens 8 Fotos, auch gleichzeitig', async () => {
		const r = await T.createItem(who(P.bearbeiten), A, TYP, '', input({ title: 'Viele Fotos' }));
		const id = (r as { id: string }).id;
		const png = new Uint8Array(
			await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
				.png()
				.toBuffer()
		);
		// verschiedene Personen, damit die Begrenzung je Person nicht greift
		const { db } = dbm;
		const extra = Array.from(
			{ length: 12 },
			(_, i) => `00000000-0000-4000-8000-00000000099${i.toString(16)}`
		);
		for (const pid of extra) {
			await db.execute(
				sql`insert into person (id, email, display_name, auth_source) values (${pid}, ${pid + '@example.com'}, 'Test', 'entra')`
			);
			await db.execute(
				sql`insert into person_area_role (person_id, area_id, role, group_id) values (${pid}, ${A}, 'bearbeiten', 'gx')`
			);
		}
		const res = await Promise.all(extra.map((pid) => T.addPhoto(who(pid), A, id, png)));
		expect(res.filter((x) => x.ok)).toHaveLength(8);
		const [{ n }] = (await db.execute(
			sql`select count(*)::int as n from item_photo where item_id = ${id}`
		)) as unknown as { n: number }[];
		expect(n).toBe(8);
		// je Person nur ein Upload gleichzeitig
		const r2 = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'',
			input({ title: 'Zwei gleichzeitig' })
		);
		const id2 = (r2 as { id: string }).id;
		const both = await Promise.all([
			T.addPhoto(who(P.bearbeiten), A, id2, png),
			T.addPhoto(who(P.bearbeiten), A, id2, png)
		]);
		expect(both.filter((x) => x.ok)).toHaveLength(1);
	});

	it('Nachprüfung P5: Transport schreibt keinen Teile-Verlauf und setzt Bestand nicht direkt', async () => {
		const { scoped } = dbm;
		await expect(
			scoped(P.transport, (tx) =>
				tx.execute(
					sql`insert into item_event (area_id, item_id, kind, person_id) values (${A}, ${itemId}, 'moved', ${P.transport})`
				)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.transport, (tx) => tx.execute(sql`update stock_level set qty = 1000`))
		).rejects.toThrow();
		await expect(
			scoped(P.transport, (tx) =>
				tx.execute(sql`insert into stock_event (area_id, stock_item_id, slot_id, delta, person_id)
					select area_id, id, ${feldMengen}, 5, ${P.transport} from stock_item limit 1`)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.leser, (tx) =>
				tx.execute(
					sql`select bestand_book_stock((select id from stock_item limit 1), ${feldMengen}, 5, null)`
				)
			)
		).rejects.toThrow();
	});

	it('Nachprüfung P8: Suche nur aus Sonderzeichen findet nichts', async () => {
		expect((await T.listItems(P.leser, A, { q: '%' })).total).toBe(0);
		expect((await T.listItems(P.leser, A, { q: '-' })).total).toBe(0);
		expect(await M.listStock(P.leser, A, '_')).toEqual([]);
	});

	it('Suche (0.68.0): Art, Schlagwort, Merkmal, mehrere Wörter; versteckte Merkmale nicht', async () => {
		const maß = '00000000-0000-4000-8000-0000000000e8';
		const { db } = dbm;
		await db.execute(sql`insert into item_type (area_id, id, name, size_kind, code_prefix) values
			(${A}, '00000000-0000-4000-8000-0000000000d8', 'Sonderart', 'none', 'SA')`);
		await db.execute(
			sql`insert into attribute_def (id, area_id, name, type) values (${maß}, ${A}, 'Breite', 'measure')`
		);
		const r = await T.createItem(
			who(P.bearbeiten),
			A,
			'00000000-0000-4000-8000-0000000000d8',
			'',
			input(
				{ title: 'Suchprobe rund', tagIds: [TAG], note: 'Geheimnotiz' },
				{ [MAT]: 'Metall', [maß]: '120,5' }
			)
		);
		expect(r.ok).toBe(true);
		const id = r.ok ? r.id : '';
		const findet = async (q: string, wer = P.leser) =>
			(await T.listItems(wer, A, { q }, 500)).rows.some((x) => x.id === id);
		for (const q of [
			'sonderart',
			'SONDER',
			'metall',
			'Tag 1',
			'rund suchprobe',
			'metall sonderart rund',
			'120,5',
			'120.5',
			'SA-0001',
			'sa1',
			'a b c d e f g h' // more words than the limit: must not match everything
		])
			expect(await findet(q), q).toBe(!q.startsWith('a b'));
		// jedes Wort muss passen; Maße nur genau; Notiz und Platzhalter nicht
		for (const q of ['metall holz', 'rund blau', '120', '20,5', 'geheimnotiz', 'me%all', 'me_all'])
			expect(await findet(q), q).toBe(false);
		// fremder Bereich sieht nichts
		expect(await findet('sonderart', P.fremd)).toBe(false);
		// abgeschaltetes Schlagwort zählt nicht mehr (die Detailseite zeigt es auch nicht)
		await db.execute(sql`update catalog_entry set active = false where id = ${TAG}`);
		expect(await findet('Tag 1')).toBe(false);
		await db.execute(sql`update catalog_entry set active = true where id = ${TAG}`);
		// Nullzeichen im Merkmalfilter führt nicht zu einem Fehler
		const f = T.filterFromParams(new URLSearchParams({ merkmal: MAT, wert: '\0Metall' }));
		expect((await T.listItems(P.leser, A, f, 500)).rows.some((x) => x.id === id)).toBe(true);
		// nicht mehr angebotenes Merkmal zählt nicht mehr
		await db.execute(sql`update attribute_def set active = false where id = ${MAT}`);
		expect(await findet('metall')).toBe(false);
		await db.execute(sql`update attribute_def set active = true where id = ${MAT}`);
	});

	it('Ohne Profil „Träger“: Ort nur Fach, Kennung eines Trägers wird nicht angenommen', async () => {
		const auf = await T.createItem(
			who(P.bearbeiten),
			A,
			TYP,
			'',
			input({ title: 'Auf Träger', place: 'wg 1' })
		);
		expect(auf.ok).toBe(true);
		await dbm.db.execute(sql`update area set profiles = '{textile}' where id = ${A}`);
		try {
			const r = await T.createItem(
				who(P.bearbeiten),
				A,
				TYP,
				'',
				input({ title: 'Ohne Träger', place: 'wg 1' })
			);
			expect(r).toMatchObject({
				ok: false,
				errors: { place: expect.stringContaining('kein Fach') }
			});
			const f = await T.createItem(
				who(P.bearbeiten),
				A,
				TYP,
				'',
				input({ title: 'Im Fach', place: 'feld 1' })
			);
			expect(f.ok).toBe(true);
			// Suche über die Kennung des Trägers nur mit Profil „Träger“
			expect((await T.listItems(P.bearbeiten, A, { q: 'wg 1' })).total).toBeGreaterThan(0);
			expect((await T.listItems(P.bearbeiten, A, { q: 'wg 1', carriers: false })).total).toBe(0);
		} finally {
			await dbm.db.execute(sql`update area set profiles = '{carrier}' where id = ${A}`);
		}
	});
});
