/** Bereichseinstellungen mit echter Datenbank: Rollen, Bereichstrennung, Ort beim Auslagern. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000b1';
const B = '00000000-0000-4000-8000-0000000000b2';
const P = {
	verwaltungA: '00000000-0000-4000-8000-0000000000d1',
	bearbeitenA: '00000000-0000-4000-8000-0000000000d2',
	leserA: '00000000-0000-4000-8000-0000000000d3',
	verwaltungB: '00000000-0000-4000-8000-0000000000d4'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const art = { name: 'Teil', sizeKind: 'none', prefix: 'TL', separator: '-', digits: 4 };

describe.skipIf(!url)('Bereichseinstellungen', () => {
	let E: typeof import('./einstellungen.ts');
	let L: typeof import('./lager.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('einstellungen');
		E = await import('./einstellungen.ts');
		L = await import('./lager.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltungA}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.bearbeitenA}, 'e@example.com', 'Max Muster', 'entra'),
				(${P.leserA}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.verwaltungB}, 'b@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltungA}, ${A}, 'verwaltung', 'g1'),
				(${P.bearbeitenA}, ${A}, 'bearbeiten', 'g2'),
				(${P.leserA}, ${A}, 'lesen', 'g3'),
				(${P.verwaltungB}, ${B}, 'verwaltung', 'g4')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Arten: Vorsilbe eindeutig im Bereich, Format geprüft, in anderem Bereich frei', async () => {
		expect((await E.createItemType(who(P.verwaltungA), A, art)).ok).toBe(true);
		const dup = await E.createItemType(who(P.verwaltungA), A, { ...art, name: 'Anderes' });
		expect(dup.ok).toBe(false);
		const bad = await E.createItemType(who(P.verwaltungA), A, { ...art, name: 'X1', prefix: 'T1' });
		expect(bad.ok).toBe(false);
		const digits = await E.createItemType(who(P.verwaltungA), A, {
			...art,
			name: 'X2',
			prefix: 'XX',
			digits: 9
		});
		expect(digits.ok).toBe(false);
		expect((await E.createItemType(who(P.verwaltungB), B, art)).ok).toBe(true);
		const s = await E.loadSettings(P.leserA, A);
		expect(s.types.map((t) => t.codePrefix)).toEqual(['TL']);
	});

	it('nur die Bereichsverwaltung pflegt (Datenbank lehnt sonst ab)', async () => {
		await expect(
			E.createItemType(who(P.bearbeitenA), A, { ...art, name: 'Fremd', prefix: 'FR' })
		).rejects.toThrow();
		await expect(E.addCatalogEntries(who(P.leserA), A, 'tag', 'Rot')).rejects.toThrow();
		// Fremder Bereich: Verwaltung B schreibt nicht in A
		await expect(E.addCatalogEntries(who(P.verwaltungB), A, 'tag', 'Rot')).rejects.toThrow();
		const s = await E.loadSettings(P.verwaltungB, A);
		expect(s.types).toHaveLength(0);
		expect(s.entries).toHaveLength(0);
	});

	it('Ändern im fremden Bereich trifft nichts', async () => {
		const [t] = (await E.loadSettings(P.verwaltungA, A)).types;
		const r = await E.updateItemType(who(P.verwaltungB), B, t.id, {
			name: 'Gekapert',
			sizeKind: 'none',
			active: true
		});
		expect(r.ok).toBe(false);
		expect((await E.loadSettings(P.verwaltungA, A)).types[0].name).toBe('Teil');
	});

	it('Vorsilbe darf sich nicht mit Trägerkennungen überschneiden – in beide Richtungen', async () => {
		expect(
			(
				await L.createCarrierType(who(P.verwaltungA), A, {
					name: 'Wagen',
					sizeHalves: 2,
					maxLoadKg: null,
					innerDims: '',
					outerDims: ''
				})
			).ok
		).toBe(true);
		const typeId = (await L.listCarrierTypes(P.verwaltungA, A))[0].id;
		expect(
			(
				await L.createCarrierSeries(who(P.verwaltungA), A, {
					typeId,
					prefix: 'WG-',
					from: 1,
					to: 3,
					digits: 4
				})
			).ok
		).toBe(true);
		const r = await E.createItemType(who(P.verwaltungA), A, {
			...art,
			name: 'Wagenteil',
			prefix: 'WG'
		});
		expect(r.ok).toBe(false);
		const s = await L.createCarrierSeries(who(P.verwaltungA), A, {
			typeId,
			prefix: 'TL-',
			from: 1,
			to: 2,
			digits: 4
		});
		expect(s.ok).toBe(false);
	});

	it('Merkmale: Auswahl braucht Werte, Farbe mit Farbcode, Typ bleibt', async () => {
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Material',
					type: 'select',
					choices: '',
					required: false
				})
			).ok
		).toBe(false);
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Material',
					type: 'select',
					choices: 'Holz\nMetall\nholz',
					required: true
				})
			).ok
		).toBe(false);
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Material',
					type: 'select',
					choices: 'Holz\nMetall',
					required: true
				})
			).ok
		).toBe(true);
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Farbe',
					type: 'color',
					choices: 'Rot #ff0000\nBlau #zzz',
					required: false
				})
			).ok
		).toBe(false);
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Farbe',
					type: 'color',
					choices: 'Rot #ff0000\nBlau',
					required: false
				})
			).ok
		).toBe(true);
		expect(
			(
				await E.createAttribute(who(P.verwaltungA), A, {
					name: 'Typ?',
					type: 'script',
					choices: '',
					required: false
				})
			).ok
		).toBe(false);
		const { attrs } = await E.loadSettings(P.leserA, A);
		const mat = attrs.find((a) => a.name === 'Material')!;
		expect(mat.choices.map((c) => c.label)).toEqual(['Holz', 'Metall']);
		expect(
			(
				await E.updateAttribute(who(P.verwaltungA), A, mat.id, {
					name: 'Werkstoff',
					choices: 'Holz',
					required: false,
					active: false
				})
			).ok
		).toBe(true);
		const after = (await E.loadSettings(P.leserA, A)).attrs.find((a) => a.id === mat.id)!;
		expect(after).toMatchObject({ name: 'Werkstoff', type: 'select', active: false });
	});

	it('Merkmale: neue ans Ende, verschieben nur Bereichsverwaltung im eigenen Bereich', async () => {
		const w = who(P.verwaltungA);
		const namen = async () => (await E.loadSettings(P.leserA, A)).attrs.map((a) => a.name);
		for (const name of ['Höhe', 'Breite'])
			expect(
				(await E.createAttribute(w, A, { name, type: 'measure', choices: '', required: false })).ok
			).toBe(true);
		const start = await namen();
		expect(start.slice(-2)).toEqual(['Höhe', 'Breite']);
		const id = (await E.loadSettings(P.leserA, A)).attrs.find((a) => a.name === 'Breite')!.id;
		expect((await E.moveAttribute(w, A, id, 'hoch')).ok).toBe(true);
		expect((await namen()).slice(-2)).toEqual(['Breite', 'Höhe']);
		// am Rand passiert nichts
		for (let i = 0; i < start.length; i++) await E.moveAttribute(w, A, id, 'hoch');
		expect((await namen())[0]).toBe('Breite');
		expect((await E.moveAttribute(w, A, id, 'hoch')).ok).toBe(true);
		// ohne Recht, aus einem anderen Bereich, unbekannt
		const vorher = await namen();
		expect(
			(await E.moveAttribute(who(P.leserA), A, id, 'runter').catch(() => ({ ok: false }))).ok
		).toBe(false);
		expect((await E.moveAttribute(who(P.verwaltungB), B, id, 'runter')).ok).toBe(false);
		expect((await E.moveAttribute(who(P.verwaltungB), A, id, 'runter')).ok).toBe(false);
		expect((await E.moveAttribute(w, A, 'kaputt', 'runter')).ok).toBe(false);
		expect(await namen()).toEqual(vorher);
		// gleichzeitig: keine doppelte Reihenfolge, kein Deadlock
		const ids = (await E.loadSettings(P.leserA, A)).attrs.map((a) => a.id);
		await Promise.all(ids.map((x, i) => E.moveAttribute(w, A, x, i % 2 ? 'hoch' : 'runter')));
		const sorts = (await E.loadSettings(P.leserA, A)).attrs.map((a) => a.sort);
		expect(new Set(sorts).size).toBe(sorts.length);
	});

	it('Kataloge: mehrere Einträge, Doppelte übersprungen, unsichtbare Zeichen entfernt', async () => {
		const r = await E.addCatalogEntries(
			who(P.verwaltungA),
			A,
			'place',
			'Ort 1\nOrt 2\nort 1\n​Ort 3'
		);
		expect(r).toMatchObject({ ok: true, added: 3, skipped: 1 });
		const again = await E.addCatalogEntries(who(P.verwaltungA), A, 'place', 'Ort 2\nOrt 4');
		expect(again).toMatchObject({ ok: true, added: 1, skipped: 1 });
		expect((await E.addCatalogEntries(who(P.verwaltungA), A, 'bogus', 'x')).ok).toBe(false);
		const places = await E.listPlaces(P.leserA, A);
		expect(places.map((p) => p.label)).toEqual(['Ort 1', 'Ort 2', 'Ort 3', 'Ort 4']);
	});

	it('Auslagern: Ort nur aus dem eigenen, aktiven Katalog; Verlauf zeigt ihn', async () => {
		const f = await L.createSurface(who(P.verwaltungA), A, {
			label: 'Fläche 1',
			site: '',
			fields: ['Feld 1'],
			capacityHalves: 4,
			slotKind: 'carrier'
		});
		expect(f.ok).toBe(true);
		const slotId = (await L.lookup(P.verwaltungA, A, 'Feld 1')).find((h) => h.kind === 'slot')!.id;
		const carrier = (await L.listCarriers(P.leserA, A, { q: 'WG-0001' }))[0];
		expect(
			(
				await L.storeCarrier(who(P.verwaltungA), A, {
					carrierId: carrier.id,
					slotId,
					confirm: false
				})
			).ok
		).toBe(true);

		await E.addCatalogEntries(who(P.verwaltungB), B, 'place', 'Ort B');
		const fremd = (await E.listPlaces(P.verwaltungB, B))[0];
		expect((await L.removeCarrier(who(P.verwaltungA), A, carrier.id, fremd.id)).ok).toBe(false);

		const tag = (await E.addCatalogEntries(who(P.verwaltungA), A, 'tag', 'Tag 1')).ok;
		expect(tag).toBe(true);
		const tagId = (await E.loadSettings(P.verwaltungA, A)).entries.find(
			(e) => e.catalog === 'tag'
		)!.id;
		expect((await L.removeCarrier(who(P.verwaltungA), A, carrier.id, tagId)).ok).toBe(false);

		const ort = (await E.listPlaces(P.leserA, A)).find((p) => p.label === 'Ort 4')!;
		const versteckt = (await E.listPlaces(P.leserA, A)).find((p) => p.label === 'Ort 3')!;
		await E.updateCatalogEntry(who(P.verwaltungA), A, versteckt.id, {
			label: 'Ort 3',
			active: false
		});
		expect((await L.removeCarrier(who(P.verwaltungA), A, carrier.id, versteckt.id)).ok).toBe(false);

		expect((await L.removeCarrier(who(P.verwaltungA), A, carrier.id, ort.id)).ok).toBe(true);
		const detail = await L.getCarrier(P.leserA, A, carrier.id);
		expect(detail!.carrier.outsideNote).toBe('Ort 4');
		expect(detail!.moves[0].place).toBe('Ort 4');
	});

	it('Datenbank verhindert Bereichswechsel und fremde Orte am Träger', async () => {
		const { db } = dbm;
		const fremd = (await E.listPlaces(P.verwaltungB, B))[0];
		const carrier = (await L.listCarriers(P.leserA, A, { q: 'WG-0002' }))[0];
		await expect(
			db.execute(sql`update carrier set outside_place_id = ${fremd.id} where id = ${carrier.id}`)
		).rejects.toThrow();
		const { scoped } = dbm;
		const entry = (await E.listPlaces(P.verwaltungA, A))[0];
		await expect(
			scoped(P.verwaltungA, (tx) =>
				tx.execute(sql`update catalog_entry set area_id = ${B} where id = ${entry.id}`)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltungA, (tx) => tx.execute(sql`update item_type set code_prefix = 'ZZ'`))
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltungA, (tx) => tx.execute(sql`delete from attribute_def`))
		).rejects.toThrow();
	});

	it('Nachprüfung P1: gleichzeitige Art und Trägerserie mit gleicher Vorsilbe – nur eine gewinnt', async () => {
		const typeId = (await L.listCarrierTypes(P.verwaltungA, A))[0].id;
		for (const vs of ['RA', 'RB', 'RC', 'RD', 'RE']) {
			const [a, c] = await Promise.all([
				E.createItemType(who(P.verwaltungA), A, { ...art, name: `Race ${vs}`, prefix: vs }),
				L.createCarrierSeries(who(P.verwaltungA), A, {
					typeId,
					prefix: `${vs}-`,
					from: 1,
					to: 50,
					digits: 4
				})
			]);
			expect([a.ok, c.ok].filter(Boolean)).toHaveLength(1);
		}
	});

	it('Nachprüfung P2: unsichtbare Zeichen umgehen die Eindeutigkeit nicht', async () => {
		for (const v of ['Tag 1\u034f', 'Tag 1\u3164', 'Tag 1\u2800']) {
			const r = await E.addCatalogEntries(who(P.verwaltungA), A, 'tag', v);
			expect(r, v).toMatchObject({ ok: true, added: 0 });
		}
		const dup = await E.createItemType(who(P.verwaltungA), A, {
			...art,
			name: 'Teil\u3164',
			prefix: 'HF'
		});
		expect(dup.ok).toBe(false);
	});

	it('Nachprüfung P4: Gesamtgrenze je Katalog', async () => {
		const { db } = dbm;
		await db.execute(sql`
			insert into catalog_entry (area_id, catalog, label)
			select ${B}, 'check', 'Status ' || n from generate_series(1, ${E.MAX_ENTRIES_PER_CATALOG}) n`);
		const r = await E.addCatalogEntries(who(P.verwaltungB), B, 'check', 'Noch einer');
		expect(r.ok).toBe(false);
	});

	it('Nachprüfung P5/P6: Datenbank lehnt Tag als Ort, next_number und Kennungsaufbau ab', async () => {
		const { scoped } = dbm;
		const carrier = (await L.listCarriers(P.leserA, A, { q: 'WG-0003' }))[0];
		const tagId = (await E.loadSettings(P.verwaltungA, A)).entries.find(
			(e) => e.catalog === 'tag'
		)!.id;
		await expect(
			scoped(P.verwaltungA, (tx) =>
				tx.execute(sql`update carrier set outside_place_id = ${tagId} where id = ${carrier.id}`)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltungA, (tx) =>
				tx.execute(
					sql`insert into item_type (area_id, name, code_prefix, next_number) values (${A}, 'nn', 'QQ', 999999)`
				)
			)
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltungA, (tx) => tx.execute(sql`update item_type set code_digits = 6`))
		).rejects.toThrow();
		await expect(
			scoped(P.verwaltungA, (tx) =>
				tx.execute(
					sql`insert into catalog_entry (area_id, catalog, label) values (${A}, 'tag', ${'x'.repeat(41)})`
				)
			)
		).rejects.toThrow();
	});

	it('Etiketten: nur Fächer und Träger des eigenen Bereichs', async () => {
		const Et = await import('./pdf/index.ts');
		const feld = (await L.lookup(P.verwaltungA, A, 'Feld 1')).find((h) => h.kind === 'slot')!;
		expect(await Et.slotLabels(P.leserA, A, feld.id, null)).toEqual([
			{ text: 'Feld 1', note: 'Fläche 1' }
		]);
		expect(await Et.slotLabels(P.verwaltungB, B, feld.id, null)).toBeNull();
		// über den eigenen Bereich, aber ohne Rolle in A: RLS liefert nichts
		expect(await Et.slotLabels(P.verwaltungB, A, feld.id, null)).toBeNull();
		const wg = await Et.carrierLabels(P.leserA, A, { q: 'wg' });
		expect(wg!.map((l) => l.text)).toEqual(['WG-0001', 'WG-0002', 'WG-0003']);
		expect(await Et.carrierLabels(P.verwaltungB, A, { q: 'wg' })).toEqual([]);
	});

	it('Verwendung (0.55.0): Teile je Art, Merkmal und Prüfstatus; nur der eigene Bereich', async () => {
		const s = await E.loadSettings(P.verwaltungA, A);
		const typ = s.types[0];
		const [{ id: chk }] = await dbm.db.execute<{ id: string }>(
			sql`insert into catalog_entry (area_id, catalog, label) values (${A}, 'check', 'Geprüft U') returning id`
		);
		await dbm.db.execute(sql`
			insert into item (area_id, item_type_id, code, search_key, title, check_id, attributes) values
				(${A}, ${typ.id}, 'U-1', 'u1', 'Eins', ${chk}, '{"m1": "x"}'),
				(${A}, ${typ.id}, 'U-2', 'u2', 'Zwei', null, '{}')`);
		const u = await E.loadUsage(P.verwaltungA, A);
		expect(u.types.get(typ.id)).toBeGreaterThanOrEqual(2);
		expect(u.entries.get(chk)).toBe(1);
		expect(u.attrs.get('m1')).toBe(1);
		// anderer Bereich sieht nichts davon
		const fremd = await E.loadUsage(P.verwaltungB, A);
		expect(fremd.types.size).toBe(0);
	});

	it('Katalog-Seite ändert nur ihren Katalog (0.55.0)', async () => {
		const [{ id: tag }] = await dbm.db.execute<{ id: string }>(
			sql`insert into catalog_entry (area_id, catalog, label) values (${A}, 'tag', 'Fremdkatalog') returning id`
		);
		const r = await E.updateCatalogEntry(
			who(P.verwaltungA),
			A,
			tag,
			{ label: 'Umbenannt', active: true },
			'check'
		);
		expect(r.ok).toBe(false);
		const [{ label }] = await dbm.db.execute<{ label: string }>(
			sql`select label from catalog_entry where id = ${tag}`
		);
		expect(label).toBe('Fremdkatalog');
	});
});
