/** Gäste (0.62.0) mit echter Datenbank: einladen, einrichten, anmelden, Ablauf, Rechte. */
import { generateHOTP } from '@oslojs/otp';
import { decodeBase32IgnorePadding } from '@oslojs/encoding';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const P = {
	ada: '00000000-0000-4000-8000-0000000003a1',
	eva: '00000000-0000-4000-8000-0000000003a2',
	max: '00000000-0000-4000-8000-0000000003a3'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });
const tage = (n: number) =>
	new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const code = (schluessel: string, versatz = 0) =>
	generateHOTP(
		decodeBase32IgnorePadding(schluessel.replace(/\s/g, '')),
		BigInt(Math.floor(Date.now() / 30_000) + versatz),
		6
	);

describe.skipIf(!url)('Gäste', () => {
	let G: typeof import('./gaeste.ts');
	let A: typeof import('./auth/access.ts');
	let S: typeof import('./auth/session.ts');
	let dbm: typeof import('./db/index.ts');
	let areaA: string;
	let areaB: string;
	let link = '';
	let schluessel = '';
	let gast = '';

	beforeAll(async () => {
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('gaeste');
		G = await import('./gaeste.ts');
		A = await import('./auth/access.ts');
		S = await import('./auth/session.ts');
		dbm = await import('./db/index.ts');
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin) values
			(${P.ada}, 'ada@example.com', 'Ada Admin', 'entra', true),
			(${P.eva}, 'eva@example.com', 'Eva Beispiel', 'entra', false),
			(${P.max}, 'max@example.com', 'Max Muster', 'entra', false)`);
		const [a] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich A', 'bereich-a') returning id`
		);
		const [b] = await dbm.db.execute<{ id: string }>(
			sql`insert into area (name, slug) values ('Bereich B', 'bereich-b') returning id`
		);
		areaA = a.id;
		areaB = b.id;
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at, valid_until)
			values (${P.eva}, ${areaA}, 'verwaltung', 'app', now(), now() + interval '20 days')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Einladen: Prüfungen, höchstens 6 Monate und bis zum eigenen Ablauf, kein internes Konto', async () => {
		const basis = { areaId: areaA, name: 'Gina Gast', neuEinrichten: false };
		expect(
			await G.gastEinladen(who(P.eva), { ...basis, mail: 'keine-mail', bis: tage(5) })
		).toMatchObject({ ok: false, feld: 'mail' });
		expect(
			await G.gastEinladen(who(P.ada), { ...basis, mail: 'gina@example.org', bis: tage(200) })
		).toMatchObject({ ok: false, feld: 'bis' });
		expect(
			await G.gastEinladen(who(P.ada), { ...basis, mail: 'gina@example.org', bis: '' })
		).toMatchObject({ ok: false, feld: 'bis' });
		// Eva ist nur noch 20 Tage Bereichsverwaltung
		expect(
			await G.gastEinladen(who(P.eva), { ...basis, mail: 'gina@example.org', bis: tage(40) })
		).toMatchObject({ ok: false, feld: 'bis' });
		expect(
			await G.gastEinladen(who(P.eva), { ...basis, mail: 'MAX@example.com', bis: tage(5) })
		).toMatchObject({ ok: false, feld: 'mail' });
		const r = await G.gastEinladen(who(P.eva), {
			...basis,
			mail: 'Gina@Example.org',
			bis: tage(10)
		});
		expect(r).toMatchObject({ ok: true, neu: true });
		if (!r.ok || !r.link) throw new Error('kein Link');
		link = r.link;
		gast = r.personId;
		const p = await A.loadPrincipal(gast, false);
		expect([...(p.roles.get(areaA) ?? [])]).toEqual(['gast']);
		// Gäste bekommen keine anderen Rollen, und Gast gibt es nicht über „Rolle geben“
		const R = await import('./personen.ts');
		expect(
			await R.rolleGeben(who(P.ada), { areaId: areaA, role: 'lesen', personId: gast, bis: '' })
		).toMatchObject({ ok: false });
		expect(
			await R.rolleGeben(who(P.ada), { areaId: areaA, role: 'gast', personId: P.max, bis: '' })
		).toMatchObject({ ok: false });
	});

	it('Einrichten: Link einmal, Schlüssel bleibt beim Neuladen, Passwortregeln, Code nötig', async () => {
		expect(await G.einrichtungLaden('x'.repeat(43))).toBeNull();
		const e1 = await G.einrichtungLaden(link);
		const e2 = await G.einrichtungLaden(link);
		expect(e1?.mail).toBe('gina@example.org');
		expect(e2?.schluessel).toBe(e1?.schluessel);
		schluessel = e1!.schluessel;
		const basis = { token: link, ip: '192.0.2.1' };
		expect(
			await G.einrichtungAbschliessen({
				...basis,
				passwort: 'kurz',
				wiederholung: 'kurz',
				code: code(schluessel)
			})
		).toMatchObject({ ok: false, feld: 'passwort' });
		expect(
			await G.einrichtungAbschliessen({
				...basis,
				passwort: 'gina-geheim-satz',
				wiederholung: 'gina-geheim-satz',
				code: code(schluessel)
			})
		).toMatchObject({ ok: false, feld: 'passwort' });
		expect(
			await G.einrichtungAbschliessen({
				...basis,
				passwort: 'ein langer satz zum merken',
				wiederholung: 'ein langer satz zum merken',
				code: '000000'
			})
		).toMatchObject({ ok: false, feld: 'code' });
		const [a, b] = await Promise.all([
			G.einrichtungAbschliessen({
				...basis,
				passwort: 'ein langer satz zum merken',
				wiederholung: 'ein langer satz zum merken',
				code: code(schluessel)
			}),
			G.einrichtungAbschliessen({
				...basis,
				passwort: 'ein anderer langer satz',
				wiederholung: 'ein anderer langer satz',
				code: code(schluessel)
			})
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
		expect(await G.einrichtungLaden(link)).toBeNull();
	});

	it('Anmelden: nur mit Passwort und frischem Code; Notfallzugang nimmt Gäste nicht', async () => {
		const pw = 'ein langer satz zum merken';
		const [c] = await dbm.db.execute<{ hash: string }>(
			sql`select password_hash as hash from local_credential where person_id = ${gast}`
		);
		// welches der beiden gleichzeitigen Passwörter gilt, ist offen
		const { verifyPassword } = await import('./auth/password.ts');
		const passwort = (await verifyPassword(c.hash, pw)) ? pw : 'ein anderer langer satz';
		expect(
			await G.gastLogin({ mail: 'gina@example.org', passwort: 'falsch', code: code(schluessel, 1) })
		).toMatchObject({ ok: false });
		// derselbe Zeitschritt wie beim Einrichten gilt nicht noch einmal
		expect(
			await G.gastLogin({ mail: 'gina@example.org', passwort, code: code(schluessel) })
		).toMatchObject({ ok: false });
		expect(
			await G.gastLogin({ mail: 'GINA@example.org ', passwort, code: code(schluessel, 1) })
		).toMatchObject({ ok: true, personId: gast });
		const L = await import('./auth/local.ts');
		expect(
			await L.localLogin({ loginName: 'gina@example.org', password: passwort, code: '123456' })
		).toMatchObject({ ok: false });
	});

	it('Sitzung: endet mit dem Zugang; Gast-Sitzung nur für Gastkonten', async () => {
		const s = await S.createSession(gast, 'gast', { ip: '192.0.2.1' });
		expect(await S.validateSession(s.token)).not.toBeNull();
		const falsch = await S.createSession(P.max, 'gast', { ip: '192.0.2.1' });
		expect(await S.validateSession(falsch.token)).toBeNull();
		await dbm.db.execute(
			sql`update person set access_until = now() - interval '1 minute' where id = ${gast}`
		);
		expect(await S.validateSession(s.token)).toBeNull();
		expect(
			await G.gastLogin({ mail: 'gina@example.org', passwort: 'x'.repeat(12), code: '000000' })
		).toMatchObject({ ok: false });
		await dbm.db.execute(
			sql`update person set access_until = now() + interval '5 days' where id = ${gast}`
		);
	});

	it('Erneut einladen: anderer Bereich, längerer Zugang; neu einrichten macht Passwort ungültig', async () => {
		const r = await G.gastEinladen(who(P.ada), {
			areaId: areaB,
			name: 'Anderer Name',
			mail: 'gina@example.org',
			bis: tage(60),
			neuEinrichten: false
		});
		expect(r).toMatchObject({ ok: true, neu: false, link: null });
		const [p] = await dbm.db.execute<{ name: string; bis: Date }>(
			sql`select display_name as name, access_until as bis from person where id = ${gast}`
		);
		expect(p.name).toBe('Gina Gast');
		expect(new Date(p.bis).getTime()).toBeGreaterThan(Date.now() + 50 * 86_400_000);
		// Eva verwaltet nur A, Gina ist jetzt auch Gast in B: Eva setzt nicht zurück
		expect(
			await G.gastEinladen(who(P.eva), {
				areaId: areaA,
				name: 'Gina Gast',
				mail: 'gina@example.org',
				bis: tage(10),
				neuEinrichten: true
			})
		).toMatchObject({ ok: false, feld: 'mail' });
		const neu = await G.gastEinladen(who(P.ada), {
			areaId: areaA,
			name: 'Gina Gast',
			mail: 'gina@example.org',
			bis: tage(10),
			neuEinrichten: true
		});
		expect(neu).toMatchObject({ ok: true, link: expect.any(String) });
		const [c] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from local_credential where person_id = ${gast}`
		);
		expect(c.n).toBe(0);
		const log = await dbm.db.execute<{ action: string }>(
			sql`select action from audit_log where entity_id = ${gast} order by id`
		);
		expect(log.map((l) => l.action)).toEqual(
			expect.arrayContaining(['person.added', 'guest.invited', 'guest.setup', 'guest.reset'])
		);
	});

	it('Rechte: Gast liest, exportiert und merkt nicht, auch nicht über die Datenbank', async () => {
		const { rolesAllow } = await import('../roles.ts');
		const rollen = new Set(['gast'] as const);
		expect(rolesAllow(rollen, 'lesen')).toBe(true);
		expect(rolesAllow(rollen, 'exportieren')).toBe(false);
		expect(rolesAllow(rollen, 'merken')).toBe(false);
		expect(rolesAllow(rollen, 'bearbeiten')).toBe(false);
		await expect(
			dbm.scoped(gast, (tx) =>
				tx.execute(
					sql`insert into watchlist (area_id, owner_id, name) values (${areaA}, ${gast}, 'Liste')`
				)
			)
		).rejects.toThrow();
	});

	it('Nur Einzelteile: kein Ort, Verlauf, Projekt – auch nicht über die Datenbank (0.66.0)', async () => {
		const { rolesAllow } = await import('../roles.ts');
		expect(rolesAllow(new Set(['gast'] as const), 'einsehen')).toBe(false);
		expect(rolesAllow(new Set(['lesen'] as const), 'einsehen')).toBe(true);
		const TYP = '00000000-0000-4000-8000-00000000c001';
		const CT = '00000000-0000-4000-8000-00000000c002';
		const CAR = '00000000-0000-4000-8000-00000000c003';
		const ITEM = '00000000-0000-4000-8000-00000000c004';
		const LOC = '00000000-0000-4000-8000-00000000c005';
		const { db } = dbm;
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${areaA}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${areaA}, 'Behälter', 2)`
		);
		await db.execute(
			sql`insert into carrier (id, area_id, code, search_key, carrier_type_id, outside_note) values (${CAR}, ${areaA}, 'WG-0001', 'WG1', ${CT}, 'Werkstatt')`
		);
		await db.execute(
			sql`insert into location (id, area_id, kind, label, search_key) values (${LOC}, ${areaA}, 'block', 'Block 1', 'BLOCK1')`
		);
		await db.execute(
			sql`insert into item (id, area_id, item_type_id, code, search_key, title, carrier_id) values (${ITEM}, ${areaA}, ${TYP}, 'TL-0001', 'TL1', 'Podest', ${CAR})`
		);
		await db.execute(
			sql`insert into item_event (area_id, item_id, kind) values (${areaA}, ${ITEM}, 'created')`
		);
		await db.execute(sql`insert into project (source, title) values ('manual', 'Projekt A')`);
		await db.execute(
			sql`insert into catalog_entry (area_id, catalog, label) values (${areaA}, 'place', 'Ort außerhalb')`
		);
		const [f1] = await db.execute<{ id: string }>(
			sql`insert into file (area_id, mime, size, status) values (${areaA}, 'image/webp', 10, 'ready') returning id`
		);
		await db.execute(
			sql`insert into file (area_id, mime, size, status) values (${areaA}, 'image/webp', 10, 'ready')`
		);
		await db.execute(
			sql`insert into item_photo (area_id, item_id, file_id) values (${areaA}, ${ITEM}, ${f1.id})`
		);
		const zaehlen = (person: string) =>
			dbm.scoped(person, async (tx) => {
				const n = async (t: string) =>
					Number(
						(await tx.execute<{ n: number }>(sql.raw(`select count(*)::int as n from ${t}`)))[0].n
					);
				return {
					item: await n('item'),
					item_type: await n('item_type'),
					carrier: await n('carrier'),
					carrier_type: await n('carrier_type'),
					location: await n('location'),
					item_event: await n('item_event'),
					project: await n('project'),
					orte: Number(
						(
							await tx.execute<{ n: number }>(
								sql`select count(*)::int as n from catalog_entry where catalog::text = 'place'`
							)
						)[0].n
					),
					file: await n('file')
				};
			});
		expect(await zaehlen(gast)).toEqual({
			item: 1,
			item_type: 1,
			carrier: 0,
			carrier_type: 0,
			location: 0,
			item_event: 0,
			project: 0,
			orte: 0,
			file: 1
		});
		// Bereichsverwaltung sieht alles
		expect(await zaehlen(P.eva)).toMatchObject({
			carrier: 1,
			location: 1,
			item_event: 1,
			project: 1
		});
		// Teileliste und Teil kommen ohne Ort an
		const T = await import('./teile.ts');
		const liste = await T.listItems(gast, areaA, {}, 50);
		expect(liste.rows).toHaveLength(1);
		expect(liste.rows[0]).toMatchObject({
			carrier: null,
			carrierId: null,
			slot: null,
			outside: null
		});
		const it = await T.getItem(gast, areaA, ITEM);
		expect(it).toMatchObject({ carrierCode: null, events: [] });
	});

	it('Namen: in einer Gast-Anfrage blendet withNames alle Namen aus', async () => {
		const { anfrage } = await import('./anfrage.ts');
		const { withNames } = await import('./lager.ts');
		const mit = await withNames([{ personId: P.max }]);
		expect(mit[0].person).toBe('Max Muster');
		const ohne = await anfrage.run({ ohneNamen: true }, () => withNames([{ personId: P.max }]));
		expect(ohne[0].person).toBe('–');
	});

	it('Aufräumen: Sitzungen beendeter Gäste weg', async () => {
		const s = await S.createSession(gast, 'gast', { ip: '192.0.2.1' });
		await dbm.db.execute(
			sql`update person set access_until = now() - interval '1 minute' where id = ${gast}`
		);
		const r = await G.gaesteAufraeumen();
		expect(r.sitzungen).toBeGreaterThanOrEqual(1);
		expect(await S.validateSession(s.token)).toBeNull();
	});

	it('Nachprüfung: fremde Bereiche setzen Gäste nicht zurück; eigene Domains keine Gäste', async () => {
		await dbm.db.execute(
			sql`update person set access_until = now() + interval '20 days' where id = ${gast}`
		);
		await dbm.db.execute(sql`update person_area_role set valid_until = now() + interval '20 days'
			where person_id = ${gast}`);
		// Gast neu eingerichtet (aus dem vorigen Schritt gibt es einen offenen Link)
		const e = await G.gastEinladen(who(P.ada), {
			areaId: areaA,
			name: 'Gina Gast',
			mail: 'gina@example.org',
			bis: tage(10),
			neuEinrichten: true
		});
		if (!e.ok || !e.link) throw new Error('kein Link');
		const k = (await G.einrichtungLaden(e.link))!.schluessel;
		expect(
			(
				await G.einrichtungAbschliessen({
					token: e.link,
					passwort: 'ein langer satz zum merken',
					wiederholung: 'ein langer satz zum merken',
					code: code(k),
					ip: '192.0.2.1'
				})
			).ok
		).toBe(true);
		// Max verwaltet nur B: kein neuer Link, Zugangsdaten bleiben
		await dbm.db
			.execute(sql`insert into person_area_role (person_id, area_id, role, group_id, granted_at)
			values (${P.max}, ${areaB}, 'verwaltung', 'app', now())`);
		const r = await G.gastEinladen(who(P.max), {
			areaId: areaB,
			name: 'Xa Beispiel',
			mail: 'gina@example.org',
			bis: tage(5),
			neuEinrichten: true
		});
		expect(r).toMatchObject({ ok: false, feld: 'mail' });
		const [c] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from local_credential where person_id = ${gast}`
		);
		expect(c.n).toBe(1);
		// ohne „neu einrichten“: nur die Rolle in B, kein Link
		expect(
			await G.gastEinladen(who(P.max), {
				areaId: areaB,
				name: 'Xa Beispiel',
				mail: 'gina@example.org',
				bis: tage(5),
				neuEinrichten: false
			})
		).toMatchObject({ ok: true, link: null });
		// Domain eines Microsoft-Kontos und erlaubte Mail-Domains sind keine Gäste
		expect(
			await G.gastEinladen(who(P.ada), {
				areaId: areaA,
				name: 'Kollegin',
				mail: 'neu@example.com',
				bis: tage(5),
				neuEinrichten: false
			})
		).toMatchObject({ ok: false, feld: 'mail' });
		// Passwort ändern: altes Passwort und Code nötig, andere Sitzungen enden
		const s1 = await S.createSession(gast, 'gast', { ip: '192.0.2.1' });
		const s2 = await S.createSession(gast, 'gast', { ip: '192.0.2.1' });
		const v1 = await S.validateSession(s1.token);
		const basis = { personId: gast, sitzungId: v1!.id, ip: '192.0.2.1' };
		expect(
			await G.passwortAendern({
				...basis,
				alt: 'falsch',
				neu: 'ein ganz neuer satz hier',
				wiederholung: 'ein ganz neuer satz hier',
				code: code(k, 1)
			})
		).toMatchObject({ ok: false });
		expect(
			await G.passwortAendern({
				...basis,
				alt: 'ein langer satz zum merken',
				neu: 'ein ganz neuer satz hier',
				wiederholung: 'ein ganz neuer satz hier',
				code: code(k, 1)
			})
		).toEqual({ ok: true });
		expect(await S.validateSession(s1.token)).not.toBeNull();
		expect(await S.validateSession(s2.token)).toBeNull();
	});

	it('Schwache Passwörter', () => {
		for (const p of [
			'passwortpasswort',
			'aaaaaaaaaaaa',
			'123456789012',
			'abcabcabcabc',
			'Passwort2024!',
			'qwertz123456'
		])
			expect(G.passwortSchwach(p), p).toBe(true);
		for (const p of ['ein langer satz zum merken', 'Blaue Tasse am Fenster', 'k7#mQ2!vL9zR'])
			expect(G.passwortSchwach(p), p).toBe(false);
	});
});
