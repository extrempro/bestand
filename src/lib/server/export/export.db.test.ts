/** Export der Listen und Notfall-Export mit echter Datenbank: Inhalt, Filter, Bereichstrennung, Ablage. */
import { existsSync } from 'node:fs';
import {
	lstat,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	stat,
	symlink,
	writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toCsv } from '../../csv.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	leser: '00000000-0000-4000-8000-0000000000c1',
	fremd: '00000000-0000-4000-8000-0000000000c4'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const CT = '00000000-0000-4000-8000-0000000000f2';
const MAT = '00000000-0000-4000-8000-0000000000e1';
const TAG = '00000000-0000-4000-8000-0000000000e2';
const BLOCK = '00000000-0000-4000-8000-0000000000b1';
const FLAECHE = '00000000-0000-4000-8000-0000000000b2';

describe.skipIf(!url)('Export', () => {
	let X: typeof import('./listen.ts');
	let N: typeof import('./notfall.ts');
	let dbm: typeof import('../db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('export');
		X = await import('./listen.ts');
		N = await import('./notfall.ts');
		dbm = await import('../db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.leser}, 'l@example.com', 'Ina Beispiel', 'entra'), (${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.leser}, ${A}, 'lesen', 'g1'), (${P.fremd}, ${B}, 'verwaltung', 'g2')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A}, 'Teil', 'none', 'TL')`
		);
		await db.execute(sql`insert into attribute_def (id, area_id, name, type, choices, required) values
			(${MAT}, ${A}, 'Material', 'select', '[{"label":"Holz"}]', false)`);
		await db.execute(
			sql`insert into catalog_entry (id, area_id, catalog, label) values (${TAG}, ${A}, 'tag', 'Tag 1')`
		);
		await db.execute(
			sql`insert into catalog_entry (area_id, catalog, label) values (${A}, 'place', 'Ort 2')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A}, 'Wagen', 2)`
		);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			(${BLOCK}, ${A}, 'block', 'Block 1', 'BLOCK1'), (${FLAECHE}, ${A}, 'surface', 'Fläche 1', 'FLÄCHE1')`);
		await db.execute(sql`insert into location (area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind, sort) values
			(${A}, 'slot', ${BLOCK}, '01 A 01', '1A1', 1, 1, 1, 2, 'carrier', 1)`);
		await db.execute(sql`insert into location (area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind, sort) values
			(${A}, 'slot', ${FLAECHE}, 'Feld 1', 'FELD1', 1, 2, 'mixed', 0)`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, slot_id) values
			(${A}, 'WG-0001', 'WG1', ${CT}, (select id from location where search_key = '1A1'))`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, outside_place_id) values
			(${A}, 'WG-0002', 'WG2', ${CT}, (select id from catalog_entry where label = 'Ort 2'))`);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, carrier_id, value_cents, attributes, tag_ids)
			values (${A}, ${TYP}, 'TL-0001', 'TL1', '=HYPERLINK("https://example.com")', (select id from carrier where code = 'WG-0001'), 1250,
				${JSON.stringify({ [MAT]: 'Holz' })}::jsonb, array[${TAG}]::uuid[])`);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, slot_id, status)
			values (${A}, ${TYP}, 'TL-0002', 'TL2', 'Teil lose', (select id from location where search_key = 'FELD1'), 'out')`);
		await db.execute(sql`insert into stock_item (id, area_id, item_type_id, code, search_key, title, unit)
			values ('00000000-0000-4000-8000-000000000221', ${A}, ${TYP}, 'TL-0100', 'TL100', 'Schrauben', 'Stück')`);
		await db.execute(sql`insert into stock_level (area_id, stock_item_id, slot_id, qty)
			values (${A}, '00000000-0000-4000-8000-000000000221', (select id from location where search_key = 'FELD1'), 40)`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Teile mit Ort, Wert, Tags und Merkmalen; Formel in der CSV entschärft', async () => {
		const t = await X.exportItems(P.leser, A, {});
		expect(t.header).toContain('Material');
		expect(t.rows).toHaveLength(2);
		const [r1, r2] = t.rows;
		expect(r1.slice(0, 9)).toEqual([
			'TL-0001',
			'=HYPERLINK("https://example.com")',
			'Teil',
			null,
			'im Bestand',
			expect.any(String),
			'WG-0001',
			'01 A 01',
			12.5
		]);
		expect(r1).toContain('Tag 1');
		expect(r1).toContain('Holz');
		expect(r2[4]).toBe('außer Haus');
		expect(r2[7]).toBe('Feld 1');
		expect(toCsv(t.header, t.rows)).toContain(`"'=HYPERLINK(""https://example.com"")"`);
		expect((await X.exportItems(P.leser, A, { status: 'out' })).rows).toHaveLength(1);
	});

	it('Bereichstrennung: fremde Person und fremder Bereich liefern nichts', async () => {
		expect((await X.exportItems(P.fremd, A, {})).rows).toHaveLength(0);
		expect((await X.exportStock(P.fremd, A, '')).rows).toHaveLength(0);
		expect((await X.exportCarriers(P.fremd, A, {})).rows).toHaveLength(0);
		expect((await X.exportItems(P.leser, B, {})).rows).toHaveLength(0);
	});

	it('Mengen je Fach und Träger mit Ort', async () => {
		expect((await X.exportStock(P.leser, A, 'schraub')).rows).toEqual([
			['TL-0100', 'Schrauben', 'Stück', 'Feld 1', 40, 40, null]
		]);
		const c = await X.exportCarriers(P.leser, A, { where: 'outside' });
		expect(c.rows).toEqual([['WG-0002', 'Wagen', null, 'Ort 2', 'nein', 0]]);
		expect((await X.exportCarriers(P.leser, A, {})).rows[0]).toEqual([
			'WG-0001',
			'Wagen',
			'01 A 01',
			null,
			'nein',
			1
		]);
	});

	it('Notfall-Bestand sortiert nach Ort, ohne Namen von Personen', async () => {
		const r = await N.emergencyRows(A);
		expect(r.counts).toEqual({ carriers: 2, items: 2, stock: 1 });
		expect(r.rows.map((x) => [x[0], x[1], x[2], x[3]])).toEqual([
			['Block 1', '01 A 01', 'WG-0001', 'TL-0001'],
			['Fläche 1', 'Feld 1', '', 'TL-0002'],
			['Fläche 1', 'Feld 1', '', 'TL-0100'],
			['außerhalb: Ort 2', '', 'WG-0002', '']
		]);
		expect(JSON.stringify(r.rows)).not.toMatch(/Beispiel/);
	});

	it('legt CSV, PDF und Abschlussmarke im Tagesordner ab; löscht nach Datum', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'notfall-'));
		// 20 Tage vor heute, dazu ein Ordner in der Zukunft und ungültige Namen
		for (let d = 11; d <= 30; d++) await mkdir(join(dir, `2026-11-${d}`));
		for (const d of ['2099-01-01', '9999-99-99', 'fremd']) await mkdir(join(dir, d));
		await writeFile(join(dir, 'liesmich.txt'), 'x');
		const r = await N.runEmergencyExport(dir, new Date('2026-12-14T10:00:00Z'));
		expect(r.day).toBe('2026-12-14');
		expect(r.areas.map((a) => a.slug)).toEqual(['bereich-a', 'bereich-b']);
		expect(r.future).toEqual(['2099-01-01']);
		const files = (await readdir(join(dir, '2026-12-14'))).sort();
		expect(files).toEqual([
			'.fertig',
			'bereich-a.csv',
			'bereich-a.pdf',
			'bereich-b.csv',
			'bereich-b.pdf'
		]);
		expect(existsSync(N.emergencyDoneToday(dir, new Date('2026-12-14T10:00:00Z')))).toBe(true);
		const csv = await readFile(join(dir, '2026-12-14', 'bereich-a.csv'), 'utf8');
		expect(csv.startsWith('\ufeffOrt;Fach;Träger')).toBe(true);
		expect(csv).toContain(`"'=HYPERLINK`);
		const pdf = await readFile(join(dir, '2026-12-14', 'bereich-a.pdf'));
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		expect(((await stat(join(dir, '2026-12-14', 'bereich-a.csv'))).mode & 0o777).toString(8)).toBe(
			'640'
		);
		// Behalten: 2026-12-01 bis heute (14 Tage); älter gelöscht; Rest bleibt
		const rest = (await readdir(dir)).sort();
		expect(rest).not.toContain('2026-11-30');
		expect(rest).toContain('2099-01-01');
		expect(rest).toEqual(
			expect.arrayContaining(['9999-99-99', 'fremd', 'liesmich.txt', '2026-12-14'])
		);
		expect(rest.filter((d) => /^2026-11-/.test(d))).toEqual([]);
	});

	it('folgt keinen Symlinks: weder Temp-Datei noch Tagesordner', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'notfall-'));
		const opfer = join(await mkdtemp(join(tmpdir(), 'opfer-')), 'opfer.txt');
		await writeFile(opfer, 'unverändert');
		await mkdir(join(dir, '2026-12-15'));
		await symlink(opfer, join(dir, '2026-12-15', 'bereich-a.csv.tmp'));
		await symlink(opfer, join(dir, '2026-12-15', 'bereich-a.csv'));
		await N.runEmergencyExport(dir, new Date('2026-12-15T10:00:00Z'));
		expect(await readFile(opfer, 'utf8')).toBe('unverändert');
		expect((await lstat(join(dir, '2026-12-15', 'bereich-a.csv'))).isSymbolicLink()).toBe(false);

		const fremd = await mkdtemp(join(tmpdir(), 'fremd-'));
		await symlink(fremd, join(dir, '2026-12-16'));
		await expect(N.runEmergencyExport(dir, new Date('2026-12-16T10:00:00Z'))).rejects.toThrow(
			/kein Verzeichnis/
		);
		expect(await readdir(fremd)).toEqual([]);
	});

	it('Teile in Blöcken über IDs, sortiert, nur im eigenen Bereich', async () => {
		const plan = await X.itemExportPlan(P.leser, A, {});
		expect(plan.total).toBe(2);
		expect(plan.ids).toHaveLength(2);
		const a = await X.itemExportBatch(P.leser, A, plan.defs, [plan.ids[1]]);
		expect(a.map((r) => r[0])).toEqual(['TL-0002']);
		const b = await X.itemExportBatch(P.leser, A, plan.defs, [...plan.ids].reverse());
		expect(b.map((r) => r[0])).toEqual(['TL-0001', 'TL-0002']);
		// IDs ohne Recht bzw. aus anderem Bereich liefern nichts
		expect(await X.itemExportBatch(P.fremd, A, plan.defs, plan.ids)).toEqual([]);
		expect(await X.itemExportBatch(P.leser, B, plan.defs, plan.ids)).toEqual([]);
	});

	it('PDF-Text ersetzt Zeichen außerhalb der Standardschrift', () => {
		expect(N.pdfText('Größe € – ok')).toBe('Größe € – ok');
		// Emoji besteht aus zwei UTF-16-Einheiten
		expect(N.pdfText('Ж😀')).toBe('???');
	});
});
