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
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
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
		await expect(
			T.addPhoto(who(P.leser), A, itemId, new Uint8Array([0xff, 0xd8, 0xff, 0]))
		).rejects.toThrow();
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
		expect((await M.listStock(P.leser, A, ''))[0]).toMatchObject({ total: 7, min: 10 });
		expect(await M.getStock(P.fremd, A, id)).toBeNull();
		await expect(
			dbm.scoped(P.bearbeiten, (tx) => tx.execute(sql`update stock_level set qty = -1`))
		).rejects.toThrow();
		expect((await L.lookup(P.leser, A, 'Feld 3'))[0].kind).toBe('slot');
	});
});
