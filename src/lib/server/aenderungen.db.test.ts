/** Änderungsscheine mit echter Datenbank: Anlegen, Rechte (RLS), Status, Verlauf, Hinweise, markierte Fassung. */
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseMarks } from './aenderungen.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = { id: '00000000-0000-4000-8000-0000000000a1', slug: 'bereich-a' };
const B = { id: '00000000-0000-4000-8000-0000000000a2', slug: 'bereich-b' };
const P = {
	bearb: '00000000-0000-4000-8000-0000000000c1',
	werk: '00000000-0000-4000-8000-0000000000c2',
	les: '00000000-0000-4000-8000-0000000000c3',
	fremd: '00000000-0000-4000-8000-0000000000c4',
	verw: '00000000-0000-4000-8000-0000000000c5',
	gast: '00000000-0000-4000-8000-0000000000c6'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const ITEM = '00000000-0000-4000-8000-0000000000e1';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const ORIGIN = 'https://bestand.example.com';

describe('Änderungsscheine: Markierungen prüfen', () => {
	it('nur gültige Formen, Farben, Punkte 0–1, eindeutige Nummern', () => {
		expect(parseMarks('')).toEqual([]);
		expect(
			parseMarks(
				JSON.stringify([
					{
						kind: 'stift',
						color: 'rot',
						points: [
							[0.1, 0.1],
							[0.2, 0.25]
						]
					},
					{
						kind: 'pfeil',
						color: 'gelb',
						points: [
							[0, 0],
							[1, 1]
						]
					},
					{
						kind: 'kreis',
						color: 'rot',
						points: [
							[0.5, 0.5],
							[0.6, 0.5]
						]
					},
					{ kind: 'nummer', color: 'rot', points: [[0.3, 0.3]], n: 1 }
				])
			)
		).toHaveLength(4);
		for (const bad of [
			'x',
			'{}',
			JSON.stringify([{ kind: 'text', color: 'rot', points: [[0, 0]] }]),
			JSON.stringify([
				{
					kind: 'stift',
					color: 'blau',
					points: [
						[0, 0],
						[1, 1]
					]
				}
			]),
			JSON.stringify([
				{
					kind: 'pfeil',
					color: 'rot',
					points: [
						[0, 0],
						[1.5, 1]
					]
				}
			]),
			JSON.stringify([{ kind: 'kreis', color: 'rot', points: [[0, 0]] }]),
			JSON.stringify([{ kind: 'nummer', color: 'rot', points: [[0, 0]], n: 0 }]),
			JSON.stringify([
				{ kind: 'nummer', color: 'rot', points: [[0, 0]], n: 2 },
				{ kind: 'nummer', color: 'rot', points: [[1, 1]], n: 2 }
			]),
			JSON.stringify(
				Array.from({ length: 201 }, () => ({ kind: 'nummer', color: 'rot', points: [[0, 0]] }))
			)
		])
			expect(parseMarks(bad)).toBeNull();
	});
});

describe.skipIf(!url)('Änderungsscheine', () => {
	let R: typeof import('./aenderungen.ts');
	let dbm: typeof import('./db/index.ts');
	let png: Buffer;
	const rows = async <T>(q: ReturnType<typeof sql>) => (await dbm.db.execute(q)) as unknown as T[];
	const form = (notes: Record<string, string> = {}) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(notes)) f.set(k, v);
		return f;
	};

	beforeAll(async () => {
		process.env.FILES_DIR = await mkdtemp(join(tmpdir(), 'bestand-files-'));
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('aenderungen');
		R = await import('./aenderungen.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A.id}, 'bereich-a', 'Bereich A'), (${B.id}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.bearb}, 'max@example.com', 'Max Muster', 'entra'), (${P.werk}, 'tom@example.com', 'Tom Muster', 'entra'),
			(${P.les}, 'ina@example.com', 'Ina Beispiel', 'entra'), (${P.fremd}, 'ben@example.com', 'Ben Beispiel', 'entra'),
			(${P.verw}, 'eva@example.com', 'Eva Beispiel', 'entra'), (${P.gast}, 'gina@example.com', 'Gina Gast', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.bearb}, ${A.id}, 'bearbeiten', 'g1'), (${P.werk}, ${A.id}, 'werkstatt', 'g2'),
			(${P.les}, ${A.id}, 'lesen', 'g3'), (${P.fremd}, ${B.id}, 'werkstatt', 'g4'),
			(${P.verw}, ${A.id}, 'verwaltung', 'g5'), (${P.gast}, ${A.id}, 'gast', 'g6')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A.id}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into item (id, area_id, item_type_id, code, search_key, title) values (${ITEM}, ${A.id}, ${TYP}, 'TL-0001', 'TL1', 'Podest')`
		);
		await db.execute(
			sql`insert into repair_recipient (area_id, label, address, preselected) values (${A.id}, 'Werkstatt', 'werkstatt@example.com', true)`
		);
		process.env.ENTRA_TENANT_ID = '00000000-0000-4000-8000-000000000001';
		process.env.ENTRA_CLIENT_ID = '00000000-0000-4000-8000-000000000002';
		process.env.ENTRA_CLIENT_CERT_PATH = '/x.pem';
		process.env.MAIL_SENDER = 'bestand@example.com';
		process.env.MAIL_ALLOWED_DOMAINS = 'example.com';
		png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#88aacc' } })
			.png()
			.toBuffer();
	});

	afterAll(async () => {
		for (const k of [
			'ENTRA_TENANT_ID',
			'ENTRA_CLIENT_ID',
			'ENTRA_CLIENT_CERT_PATH',
			'MAIL_SENDER',
			'MAIL_ALLOWED_DOMAINS'
		])
			delete process.env[k];
		await dbm?.closeDb();
	});

	let id = '';

	it('Anlegen mit Foto, Markierungen und Texten; Nummer, Verlauf, Hinweis an die Werkstatt, Mail nur mit Link', async () => {
		const marks = JSON.stringify([
			{
				kind: 'kreis',
				color: 'rot',
				points: [
					[0.5, 0.5],
					[0.6, 0.5]
				]
			},
			{ kind: 'nummer', color: 'gelb', points: [[0.3, 0.3]], n: 1 },
			{ kind: 'nummer', color: 'rot', points: [[0.7, 0.3]], n: 12 }
		]);
		const r = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: 'Kante abgebrochen,\nbitte ausbessern',
				urgency: 'eilig',
				marks,
				photo: new File([new Uint8Array(png)], 'foto.png', { type: 'image/png' }),
				form: form({
					'notiz-1': 'hier abgebrochen',
					'notiz-12': '  Farbe  ',
					'notiz-5': 'gibt es nicht'
				})
			},
			ORIGIN
		);
		expect(r).toMatchObject({ ok: true, number: 1 });
		if (!r.ok) throw new Error();
		id = r.id;
		const d = (await R.getRepair(P.les, A.id, id))!;
		expect([d.status, d.urgency, d.description, d.notes]).toEqual([
			'offen',
			'eilig',
			'Kante abgebrochen,\nbitte ausbessern',
			[
				{ n: 1, text: 'hier abgebrochen' },
				{ n: 12, text: 'Farbe' }
			]
		]);
		expect(d.renderPending).toBe(true);
		expect(d.events).toMatchObject([{ status: 'offen', person: 'Max Muster' }]);
		const n = await rows<{ person_id: string; label: string }>(
			sql`select person_id, label from notification`
		);
		expect(n).toEqual([{ person_id: P.werk, label: 'Neuigkeiten zu Änderungsschein 1' }]);
		const m = await rows<{ to_address: string; body: string }>(
			sql`select to_address, body from mail_outbox`
		);
		expect(m).toHaveLength(1);
		expect(m[0].to_address).toBe('werkstatt@example.com');
		expect(m[0].body).toContain(`${ORIGIN}/bereich/bereich-a/aenderungen/${id}`);
		expect(m[0].body).not.toMatch(/Kante|Podest|TL-0001/);
		// zweiter Schein: Nummer 2, ohne Foto
		const r2 = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: 'Rollen prüfen',
				urgency: 'normal',
				marks: '',
				photo: null,
				form: form()
			},
			undefined
		);
		expect(r2).toMatchObject({ ok: true, number: 2 });
	});

	it('Fehler am Feld: Beschreibung, Dringlichkeit, Markierungen ohne Foto, Teil aus anderem Bereich', async () => {
		const r = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: ' x ',
				urgency: 'egal',
				marks: JSON.stringify([{ kind: 'nummer', color: 'rot', points: [[0, 0]], n: 1 }]),
				photo: null,
				form: form()
			},
			undefined
		);
		expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual([
			'beschreibung',
			'dringlichkeit',
			'markierungen'
		]);
		expect(
			await R.createRepair(
				who(P.bearb),
				B,
				{
					itemId: ITEM,
					description: 'abc',
					urgency: 'normal',
					marks: '',
					photo: null,
					form: form()
				},
				undefined
			)
		).toMatchObject({ ok: false });
		const fake = new File([Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')], 'x.svg');
		const f = await R.createRepair(
			who(P.bearb),
			A,
			{ itemId: ITEM, description: 'abc', urgency: 'normal', marks: '', photo: fake, form: form() },
			undefined
		);
		expect(f.ok ? null : f.errors.foto).toMatch(/JPEG, PNG oder WebP/);
	});

	it('Grenzen: zu viele Punkte, zu lange Texte, Beschreibung aus Emoji – Meldung statt Fehler', async () => {
		const strich = () => ({
			kind: 'stift',
			color: 'rot',
			points: Array.from({ length: 500 }, (_, i) => [Math.random(), i / 500])
		});
		const viel = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: 'abc',
				urgency: 'normal',
				marks: JSON.stringify([strich(), strich(), strich(), strich(), strich()]),
				photo: new File([new Uint8Array(png)], 'f.png'),
				form: form()
			},
			undefined
		);
		expect(viel.ok ? null : viel.errors.markierungen).toMatch(/Zu viele/);
		const nummern = Array.from({ length: 60 }, (_, i) => ({
			kind: 'nummer',
			color: 'rot',
			points: [[0.5, 0.5]],
			n: i + 1
		}));
		const texte = Object.fromEntries(nummern.map((m) => [`notiz-${m.n}`, 'ä'.repeat(300)]));
		const lang = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: 'abc',
				urgency: 'normal',
				marks: JSON.stringify(nummern),
				photo: new File([new Uint8Array(png)], 'f.png'),
				form: form(texte)
			},
			undefined
		);
		expect(lang.ok ? null : lang.errors.markierungen).toMatch(/zu lang/);
		const emoji = await R.createRepair(
			who(P.bearb),
			A,
			{
				itemId: ITEM,
				description: '😀😀',
				urgency: 'normal',
				marks: '',
				photo: null,
				form: form()
			},
			undefined
		);
		expect(emoji.ok ? null : emoji.errors.beschreibung).toMatch(/mindestens 3/);
	});

	it('Rechte: Werkstatt setzt den Status, „Nur lesen“ und fremder Bereich nicht; Werkstatt legt nicht an', async () => {
		expect(await R.setRepairStatus(who(P.les), A, id, 'erledigt')).toMatchObject({ ok: false });
		expect(await R.setRepairStatus(who(P.fremd), A, id, 'erledigt')).toMatchObject({ ok: false });
		expect(await R.setRepairStatus(who(P.werk), A, id, 'egal')).toMatchObject({ ok: false });
		expect(await R.setRepairStatus(who(P.werk), A, id, 'in_arbeit')).toEqual({ ok: true });
		// gleicher Status: kein weiterer Verlauf
		expect(await R.setRepairStatus(who(P.werk), A, id, 'in_arbeit')).toEqual({ ok: true });
		// Zeitpunkt setzt die Datenbank, nicht die App
		await expect(
			dbm.scoped(P.werk, (tx) =>
				tx.execute(sql`update repair_order set updated_at = '2000-01-01' where id = ${id}`)
			)
		).rejects.toThrow();
		await expect(
			dbm.scoped(P.bearb, (tx) =>
				tx.execute(
					sql`insert into repair_order (area_id, number, item_id, description, created_by, marks) values (${A.id}, 0, ${ITEM}, 'abc', ${P.bearb}, '{}'::jsonb)`
				)
			)
		).rejects.toThrow();
		expect(await R.getRepair(P.fremd, B.id, id)).toBeNull();
		expect(await R.getRepair(P.fremd, A.id, id)).toBeNull();
		const d = (await R.getRepair(P.bearb, A.id, id))!;
		expect(d.events.map((e) => [e.status, e.person])).toEqual([
			['offen', 'Max Muster'],
			['in_arbeit', 'Tom Muster']
		]);
		// Hinweis an die anlegende Person
		const n = await rows<{ person_id: string }>(
			sql`select person_id from notification where person_id = ${P.bearb}`
		);
		expect(n).toHaveLength(1);
		// direkt in der Datenbank: Werkstatt legt nicht an, ändert keine Beschreibung, kein fremder Verlauf
		await expect(
			dbm.scoped(P.werk, (tx) =>
				tx.execute(
					sql`insert into repair_order (area_id, number, item_id, description, created_by) values (${A.id}, 0, ${ITEM}, 'abc', ${P.werk})`
				)
			)
		).rejects.toThrow();
		await expect(
			dbm.scoped(P.bearb, (tx) =>
				tx.execute(sql`update repair_order set description = 'neu' where id = ${id}`)
			)
		).rejects.toThrow();
		await expect(
			dbm.scoped(P.bearb, (tx) =>
				tx.execute(
					sql`insert into repair_event (area_id, repair_id, status) values (${A.id}, ${id}, 'erledigt')`
				)
			)
		).rejects.toThrow();
		await expect(
			dbm.scoped(P.bearb, (tx) =>
				tx.execute(
					sql`insert into repair_order (area_id, number, item_id, description, created_by, status) values (${A.id}, 0, ${ITEM}, 'abc', ${P.bearb}, 'erledigt')`
				)
			)
		).rejects.toThrow();
	});

	it('Worker: Original verarbeiten, markierte Fassung zeichnen; Auslieferung nur mit Leserecht', async () => {
		const { processPending, variantPath } = await import('../../../worker/bilder.ts');
		const { renderPendingMarks } = await import('../../../worker/markierung.ts');
		expect(await processPending()).toBe(1);
		expect(await renderPendingMarks()).toBe(1);
		const d = (await R.getRepair(P.bearb, A.id, id))!;
		expect(d.renderPending).toBe(false);
		expect(d.markedFileId).not.toBeNull();
		const T = await import('./teile.ts');
		const f = (await T.fileForServe(P.les, d.markedFileId!))!;
		expect(f).not.toBeNull();
		expect(await T.fileForServe(P.les, d.photoFileId!)).not.toBeNull();
		expect(await T.fileForServe(P.fremd, d.markedFileId!)).toBeNull();
		// markiert: andere Pixel als das Original an der Stelle des Kreises
		const img = await readFile(variantPath(f.sha256, 'gross'));
		const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
		const at = (x: number, y: number) =>
			data[(Math.round(y) * info.width + Math.round(x)) * info.channels];
		expect(at(info.width * 0.6, info.height * 0.5)).toBeGreaterThan(150);
		expect(Math.abs(at(10, 10) - 0x88)).toBeLessThan(10);
		// Aufräumen löscht Fotos von Änderungsscheinen nicht
		await dbm.db.execute(sql`update file set created_at = now() - interval '2 days'`);
		const { removeOrphans } = await import('../../../worker/bilder.ts');
		await removeOrphans();
		expect(await T.fileForServe(P.les, d.markedFileId!)).not.toBeNull();
	});

	it('Empfänger: pflegen nur die Bereichsverwaltung, nur Personen mit Rolle und erlaubte Adressen', async () => {
		const E = await import('./empfaenger.ts');
		const add = (p: string, area: string, x: Parameters<typeof E.addRecipient>[2]) =>
			E.addRecipient(who(p), area, x).then((r) => r.ok);
		const postfach = { label: 'Lager', address: 'Lager@example.com', preselected: false };
		for (const p of [P.bearb, P.les, P.werk, P.gast, P.fremd])
			expect(await add(p, A.id, postfach), p).toBe(false);
		expect(await add(P.verw, B.id, postfach)).toBe(false);
		expect(await add(P.verw, A.id, postfach)).toBe(true);
		expect(await add(P.verw, A.id, postfach)).toBe(false);
		for (const address of ['x@fremd.example', 'kaputt', ''])
			expect(await add(P.verw, A.id, { ...postfach, address })).toBe(false);
		expect(await add(P.verw, A.id, { ...postfach, label: ' ', address: 'a@example.com' })).toBe(
			false
		);
		// Personen: nur mit Rolle im Bereich, keine Gäste
		for (const personId of [P.gast, P.fremd, 'kaputt'])
			expect(await add(P.verw, A.id, { personId, preselected: false })).toBe(false);
		expect(await add(P.verw, A.id, { personId: P.les, preselected: false })).toBe(true);
		const liste = await E.listRecipients(P.les, A.id);
		expect(liste.map((r) => [r.name, r.address, r.preselected])).toEqual([
			['Ina Beispiel', 'ina@example.com', false],
			['Lager', 'lager@example.com', false],
			['Werkstatt', 'werkstatt@example.com', true]
		]);
		expect(await E.listRecipients(P.gast, A.id)).toEqual([]);
		expect(await E.listRecipients(P.fremd, A.id)).toEqual([]);
		const frei = (await E.addablePersons(A.id, liste)).map((p) => p.name);
		expect(frei).toEqual(['Eva Beispiel', 'Max Muster', 'Tom Muster']);
		// Vorauswahl und Entfernen: weder Bearbeiten noch die Verwaltung über einen anderen Bereich
		const lager = liste[1].id;
		expect(await E.preselectRecipient(who(P.bearb), A.id, lager, true)).toBe(false);
		expect(await E.removeRecipient(who(P.bearb), A.id, lager)).toBe(false);
		expect(await E.removeRecipient(who(P.verw), B.id, lager)).toBe(false);
		expect(await E.preselectRecipient(who(P.verw), A.id, lager, true)).toBe(true);
		expect(await E.preselectRecipient(who(P.verw), A.id, lager, false)).toBe(true);
		await expect(
			dbm.scoped(P.verw, (tx) =>
				tx.execute(sql`update repair_recipient set address = 'neu@example.com'`)
			)
		).rejects.toThrow();
	});

	it('Anlegen: gewählte Empfänger bekommen die Mail, Personen auch den Hinweis; fremde Auswahl abgelehnt', async () => {
		const E = await import('./empfaenger.ts');
		const { db } = dbm;
		const anlegen = (over: object) =>
			R.createRepair(
				who(P.bearb),
				A,
				{
					itemId: ITEM,
					description: 'Schloss tauschen',
					urgency: 'normal',
					marks: '',
					photo: null,
					form: form(),
					...over
				},
				ORIGIN
			);
		const liste = await E.listRecipients(P.bearb, A.id);
		const id = (n: string) => liste.find((r) => r.name === n)!.id;
		await db.execute(sql`delete from mail_outbox`);
		await db.execute(sql`delete from notification`);
		const [b] = await rows<{ id: string }>(
			sql`insert into repair_recipient (area_id, label, address) values (${B.id}, 'Fremd', 'b@example.com') returning id`
		);
		for (const recipientIds of [[b.id], ['kaputt'], [id('Lager'), b.id]]) {
			const r = await anlegen({ recipientIds });
			expect(r.ok ? [] : Object.keys(r.errors)).toEqual(['empfaenger']);
		}
		const morgen = R.heute(new Date(Date.now() + 86_400_000));
		const r = await anlegen({
			recipientIds: [id('Lager'), id('Ina Beispiel').toUpperCase()],
			dueOn: morgen
		});
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		const an = async () =>
			(await rows<{ to_address: string }>(sql`select to_address from mail_outbox order by 1`)).map(
				(m) => m.to_address
			);
		expect(await an()).toEqual(['ina@example.com', 'lager@example.com']);
		expect(
			(await rows<{ p: string }>(sql`select person_id as p from notification order by 1`)).map(
				(n) => n.p
			)
		).toEqual([P.werk, P.les]);
		const d = (await R.getRepair(P.les, A.id, r.id))!;
		expect([d.dueOn, d.recipients]).toEqual([morgen, ['Ina Beispiel', 'Lager']]);
		// niemand gewählt: keine Mail
		await db.execute(sql`delete from mail_outbox`);
		expect((await anlegen({ recipientIds: [] })).ok).toBe(true);
		expect(await an()).toEqual([]);
		// Datum: nicht gestern, nicht zu weit, nur gültige Tage
		for (const dueOn of [
			R.heute(new Date(Date.now() - 2 * 86_400_000)),
			'2199-01-01',
			'2027-02-30',
			'x'
		]) {
			const f = await anlegen({ dueOn });
			expect(f.ok ? [] : Object.keys(f.errors), dueOn).toEqual(['fertigBis']);
		}
		// Adresse einer fremden Domain: Hinweis in der App, keine Mail; Liste sagt es
		await db.execute(sql`update person set email = 'ina@fremd.example' where id = ${P.les}`);
		expect(
			(await E.listRecipients(P.verw, A.id)).find((x) => x.name === 'Ina Beispiel')
		).toMatchObject({ usable: true, mail: false });
		await db.execute(sql`update person set email = 'ina@example.com' where id = ${P.les}`);
		// viele Mails in kurzer Zeit: abgelehnt, nichts angelegt
		while (R.mailLimiter.acquire(P.bearb) === 0);
		const viel = await anlegen({ recipientIds: [id('Lager')] });
		expect(viel.ok ? [] : Object.keys(viel.errors)).toEqual(['empfaenger']);
		R.mailLimiter.reset(P.bearb);
		// ohne Rolle im Bereich: nicht mehr wählbar, keine Mail mehr
		await db.execute(sql`delete from person_area_role where person_id = ${P.les}`);
		expect((await anlegen({ recipientIds: [id('Ina Beispiel')] })).ok).toBe(false);
		expect((await R.getRepair(P.bearb, A.id, r.id))!.recipients).toEqual([
			'Lager',
			'Person ohne Rolle im Bereich'
		]);
		await db.execute(
			sql`insert into person_area_role (person_id, area_id, role, group_id) values (${P.les}, ${A.id}, 'lesen', 'g3')`
		);
		// Datenbank: Empfänger nur an eigenen Scheinen und aus demselben Bereich, nichts löschen
		const direkt = (p: string, recipient: string) =>
			dbm.scoped(p, (tx) =>
				tx.execute(
					sql`insert into repair_order_recipient (repair_id, recipient_id, area_id) values (${r.id}, ${recipient}, ${A.id})`
				)
			);
		await expect(direkt(P.verw, id('Werkstatt'))).rejects.toThrow();
		await expect(direkt(P.les, id('Werkstatt'))).rejects.toThrow();
		await expect(direkt(P.bearb, b.id)).rejects.toThrow();
		// nachträglich auch am eigenen Schein nicht
		await expect(direkt(P.bearb, id('Werkstatt'))).rejects.toThrow();
		await expect(
			dbm.scoped(P.verw, (tx) => tx.execute(sql`delete from repair_order_recipient`))
		).rejects.toThrow();
		// Löschfrist: Personen fallen weg, Postfächer bleiben
		await db.execute(sql`update repair_order set updated_at = '2019-05-01' where id = ${r.id}`);
		await (await import('./loeschfrist.ts')).anonymizeBefore(new Date('2020-01-01'));
		expect((await R.getRepair(P.verw, A.id, r.id))!.recipients).toEqual(['Lager']);
		// aus der Liste genommen: verschwindet auch am Schein
		expect(await E.removeRecipient(who(P.verw), A.id, id('Lager'))).toBe(true);
		expect((await R.getRepair(P.verw, A.id, r.id))!.recipients).toEqual([]);
	});

	it('Löschfrist: Änderungsscheine verlieren nach Ablauf die Namen, auch offene; neue nicht', async () => {
		expect(await R.setRepairStatus(who(P.werk), A, id, 'erledigt')).toEqual({ ok: true });
		await dbm.db.execute(sql`update repair_order set updated_at = '2020-01-01' where id = ${id}`);
		const L = await import('./loeschfrist.ts');
		const r = await L.anonymizeBefore(new Date('2024-01-01T00:00:00Z'));
		expect([r.repairs, r.repairEvents]).toEqual([1, 3]);
		const d = (await R.getRepair(P.bearb, A.id, id))!;
		expect(d.events.map((e) => e.person)).toEqual(['–', '–', '–']);
		const [offen] = await rows<{ created_by: string | null }>(
			sql`select created_by from repair_order where number = 2`
		);
		expect(offen.created_by).toBe(P.bearb);
		const [vorher] = await rows<{ at: string }>(
			sql`select updated_at::text as at from repair_order where number = 2`
		);
		await dbm.db.execute(sql`update repair_order set updated_at = '2020-01-01' where number = 2`);
		expect((await L.anonymizeBefore(new Date('2024-01-01T00:00:00Z'))).repairs).toBe(1);
		await dbm.db.execute(
			sql`update repair_order set updated_at = ${vorher.at}, created_by = ${P.bearb} where number = 2`
		);
	});

	it('Liste: Filter je Status, nur meine, Zahlen passen zu den Listen; fremder Bereich sieht nichts', async () => {
		const z = await R.countRepairs(P.les, A.id);
		expect(z.alle).toBeGreaterThan(0);
		expect(z.unerledigt).toBe(z.offen + z.in_arbeit);
		expect(z.alle).toBe(z.offen + z.in_arbeit + z.erledigt);
		for (const status of R.REPAIR_LIST_STATUS) {
			const l = await R.listRepairs(P.les, A.id, { status });
			expect(l).toHaveLength(z[status]);
		}
		expect(
			(await R.listRepairs(P.les, A.id, { status: 'in_arbeit' })).every(
				(r) => r.status === 'in_arbeit'
			)
		).toBe(true);
		// nur meine: „Nur lesen“ hat keine angelegt, „Bearbeiten“ alle
		expect(await R.listRepairs(P.les, A.id, { status: 'alle', mine: true })).toEqual([]);
		expect((await R.countRepairs(P.les, A.id, true)).alle).toBe(0);
		const meine = await R.listRepairs(P.bearb, A.id, { status: 'alle', mine: true });
		expect(meine.length).toBeGreaterThan(0);
		expect((await R.countRepairs(P.bearb, A.id, true)).alle).toBe(meine.length);
		expect(meine.every((r) => r.mine)).toBe(true);
		expect(meine[0].summary.length).toBeLessThanOrEqual(80);
		expect(await R.countRepairs(P.fremd, A.id)).toEqual({
			offen: 0,
			in_arbeit: 0,
			erledigt: 0,
			alle: 0,
			unerledigt: 0
		});
		expect(R.repairStatusFromParam('x')).toBe('unerledigt');
		expect(R.repairStatusFromParam('erledigt')).toBe('erledigt');
	});
});
