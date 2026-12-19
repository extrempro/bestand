/** Belege mit echter Datenbank: Positionen aus Merklisten, Absender, PDF. */
import { writeFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanLines, parseBelegForm } from './belege.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const P = {
	verw: '00000000-0000-4000-8000-0000000000c1',
	bearb: '00000000-0000-4000-8000-0000000000c2',
	les: '00000000-0000-4000-8000-0000000000c3'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const CT = '00000000-0000-4000-8000-0000000000d2';
const CAR = '00000000-0000-4000-8000-0000000000e1';
const SI = '00000000-0000-4000-8000-0000000000e2';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe('Belege: Eingaben', () => {
	it('mehrzeilige Texte begrenzt, Steuer- und Richtungszeichen entfernt', () => {
		expect(cleanLines('  Firma A \r\n\r\n Straße 1‮ \n', 6, 60)).toBe('Firma A\n\nStraße 1');
		expect(cleanLines('a\nb\nc\nd\ne\nf\ng', 6, 60)).toBeNull();
		expect(cleanLines('x'.repeat(61), 6, 60)).toBeNull();
		expect(
			parseBelegForm({ art: 'warenliste', empfaenger: '', zweck: '', datum: '2030-02-29' })
		).toMatchObject({ ok: false });
		expect(
			parseBelegForm({ art: 'pdf', empfaenger: '', zweck: '', datum: '2030-02-28' })
		).toMatchObject({ ok: false });
		for (const art of ['constructor', '__proto__', 'toString', 'hasOwnProperty'])
			expect(parseBelegForm({ art, empfaenger: '', zweck: '', datum: '2030-02-28' })).toMatchObject(
				{ ok: false }
			);
		expect(
			parseBelegForm({
				art: 'lieferschein',
				empfaenger: 'Firma B',
				zweck: 'Probe',
				datum: '2030-02-28'
			})
		).toMatchObject({
			ok: true,
			art: 'lieferschein',
			recipient: 'Firma B'
		});
	});
});

describe.skipIf(!url)('Belege', () => {
	let B: typeof import('./belege.ts');
	let L: typeof import('./merklisten.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('belege');
		B = await import('./belege.ts');
		L = await import('./merklisten.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.verw}, 'v@example.com', 'Eva Beispiel', 'entra'), (${P.bearb}, 'b@example.com', 'Max Muster', 'entra'),
			(${P.les}, 'l@example.com', 'Ina Beispiel', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.verw}, ${A}, 'verwaltung', 'g1'), (${P.bearb}, ${A}, 'bearbeiten', 'g2'), (${P.les}, ${A}, 'lesen', 'g3')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A}, 'Behälter', 2)`
		);
		await db.execute(
			sql`insert into carrier (id, area_id, code, search_key, carrier_type_id, outside_note) values (${CAR}, ${A}, 'WG-0001', 'WG1', ${CT}, 'Werkstatt')`
		);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, value_cents, weight_grams, origin_country, carrier_id, status) values
			(${A}, ${TYP}, 'TL-0001', 'TL1', 'Podest mit sehr langer Bezeichnung, die im Beleg umbrechen muss, damit nichts abgeschnitten wird', 125000, 48500, 'DE', null, 'stock'),
			(${A}, ${TYP}, 'TL-0002', 'TL2', 'Treppe', 40000, 120000, 'AT', ${CAR}, 'stock'),
			(${A}, ${TYP}, 'TL-0003', 'TL3', 'Geländer', null, 8000, null, ${CAR}, 'stock'),
			(${A}, ${TYP}, 'TL-0004', 'TL4', 'Ausgesondert', 100, 100, 'DE', ${CAR}, 'retired')`);
		await db.execute(
			sql`insert into stock_item (id, area_id, item_type_id, code, search_key, title, unit) values (${SI}, ${A}, ${TYP}, 'TL-0100', 'TL100', 'Schrauben', 'Pack')`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Absender nur Bereichsverwaltung; Positionen: Träger mit Ladung, Warenliste ohne Träger und Mengenartikel', async () => {
		expect(await B.saveSender(who(P.bearb), A, 'Firma A')).toMatchObject({ ok: false });
		expect(await B.saveSender(who(P.verw), A, 'Firma A\nAbteilung B\nStraße 1\n12345 Ort')).toEqual(
			{ ok: true }
		);
		expect(await B.loadSender(P.les, A)).toBe('Firma A\nAbteilung B\nStraße 1\n12345 Ort');
		// Audit-Eintrag ohne den Text (0.55.1)
		const log = (await dbm.db.execute(
			sql`select actor_id, details from audit_log where action = 'area.sender' and area_id = ${A}`
		)) as unknown as { actor_id: string; details: Record<string, unknown> }[];
		expect(log).toHaveLength(1);
		expect(log[0]).toMatchObject({ actor_id: P.verw, details: { lines: 4 } });
		expect(JSON.stringify(log[0].details)).not.toContain('Firma');
		const [{ id: item1 }] = (await dbm.db.execute(
			sql`select id from item where code = 'TL-0001'`
		)) as unknown as { id: string }[];
		const [{ id: item2 }] = (await dbm.db.execute(
			sql`select id from item where code = 'TL-0002'`
		)) as unknown as { id: string }[];
		const r = await L.addEntry(who(P.bearb), A, { listId: '', kind: 'teil', targetId: item1 });
		if (!r.ok) throw new Error();
		await L.addEntry(who(P.bearb), A, { listId: r.listId, kind: 'traeger', targetId: CAR });
		// Teil steht schon über den Träger in der Liste: nur einmal
		await L.addEntry(who(P.bearb), A, { listId: r.listId, kind: 'teil', targetId: item2 });
		await L.addEntry(who(P.bearb), A, { listId: r.listId, kind: 'menge', targetId: SI });
		const list = (await L.getList(P.bearb, A, r.listId))!;
		const ls = await B.positions(P.bearb, A, list, 'lieferschein');
		expect(ls.positions.map((p) => [p.code, p.title, p.qty, p.note ?? ''])).toEqual([
			['TL-0001', expect.stringContaining('Podest'), 1, ''],
			['WG-0001', 'Träger', 1, 'mit 2 Teilen'],
			['TL-0002', 'Treppe', 1, ''],
			['TL-0003', 'Geländer', 1, ''],
			['TL-0100', 'Schrauben', null, '']
		]);
		const wl = await B.positions(P.bearb, A, list, 'warenliste');
		expect(wl.positions.map((p) => p.code)).toEqual(['TL-0001', 'TL-0002', 'TL-0003']);
		expect([wl.missing, wl.skippedStock]).toEqual([1, 1]);
		const kopf = {
			sender: await B.loadSender(P.bearb, A),
			recipient: 'Firma B\nWeg 2\n54321 Ort',
			purpose: 'Probe',
			date: '2030-02-28',
			listName: list.name
		};
		const pdf1 = await B.belegPdf({ ...kopf, art: 'lieferschein' }, ls.positions);
		const pdf2 = await B.belegPdf({ ...kopf, art: 'warenliste' }, wl.positions);
		for (const pdf of [pdf1, pdf2]) {
			expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
			expect(pdf.length).toBeGreaterThan(1000);
		}
		if (process.env.BELEG_MUSTER) {
			writeFileSync(`${process.env.BELEG_MUSTER}/lieferschein.pdf`, pdf1);
			writeFileSync(`${process.env.BELEG_MUSTER}/warenliste.pdf`, pdf2);
		}
		// direkt gemerktes ausgesondertes Teil steht auf keinem Beleg
		const [{ id: item4 }] = (await dbm.db.execute(
			sql`select id from item where code = 'TL-0004'`
		)) as unknown as { id: string }[];
		await L.addEntry(who(P.bearb), A, { listId: r.listId, kind: 'teil', targetId: item4 });
		const list2 = (await L.getList(P.bearb, A, r.listId))!;
		for (const art of ['lieferschein', 'warenliste'] as const)
			expect(
				(await B.positions(P.bearb, A, list2, art)).positions.map((p) => p.code)
			).not.toContain('TL-0004');
		// viele Positionen: mehrere Seiten ohne Fehler
		const viele = Array.from({ length: 120 }, (_, i) => ({
			...wl.positions[i % 3],
			code: `TL-${1000 + i}`
		}));
		const pdf3 = await B.belegPdf({ ...kopf, art: 'warenliste' }, viele);
		expect(pdf3.toString('latin1').match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(2);
	});
});
