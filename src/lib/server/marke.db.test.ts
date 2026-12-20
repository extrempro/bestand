/** Branding mit echter Datenbank: Kennfarbe nur gültig und nur für die Bereichsverwaltung, Protokoll. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	verwaltungA: '00000000-0000-4000-8000-0000000000c1',
	leserA: '00000000-0000-4000-8000-0000000000c3',
	verwaltungB: '00000000-0000-4000-8000-0000000000c4'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe.skipIf(!url)('Branding', () => {
	let M: typeof import('./marke.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('marke');
		M = await import('./marke.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltungA}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.leserA}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.verwaltungB}, 'b@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltungA}, ${A}, 'verwaltung', 'g1'),
				(${P.leserA}, ${A}, 'lesen', 'g3'),
				(${P.verwaltungB}, ${B}, 'verwaltung', 'g4')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Kennfarbe: speichern, zu hell mit Vorschlag, nur Verwaltung des eigenen Bereichs', async () => {
		expect(await M.saveKennfarbe(who(P.verwaltungA), A, '#0f8a8a')).toEqual({ ok: true });
		const zuHell = await M.saveKennfarbe(who(P.verwaltungA), A, '#f0e9c5');
		expect(zuHell.ok).toBe(false);
		expect(zuHell.ok === false && zuHell.vorschlag).toMatch(/^#[0-9a-f]{6}$/);
		expect((await M.saveKennfarbe(who(P.verwaltungA), A, '#0f8a8a;}x{')).ok).toBe(false);
		// Leser und fremde Bereichsverwaltung: kein Recht (RLS)
		expect(await M.saveKennfarbe(who(P.leserA), A, '#0b6b6b')).toEqual({
			ok: false,
			message: 'Kein Recht.'
		});
		expect(await M.saveKennfarbe(who(P.verwaltungB), A, '#0b6b6b')).toEqual({
			ok: false,
			message: 'Kein Recht.'
		});
		const { db } = dbm;
		const [row] = await db.execute<{ color: string }>(
			sql`select color from area_document where area_id = ${A}`
		);
		expect(row.color).toBe('#0f8a8a');
		// Protokoll
		const [log] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'area.color' and area_id = ${A}`
		);
		expect(log.n).toBe(1);
	});

	it('Datenbank lehnt alles außer #rrggbb ab', async () => {
		const { db } = dbm;
		for (const boese of ['#FFFFFF', '#fff;}', 'red', '#0f8a8a ']) {
			await expect(
				db.execute(sql`update area_document set color = ${boese} where area_id = ${A}`)
			).rejects.toThrow();
		}
	});

	it('Akzentfarbe: nur mit Kontrast, zurücksetzen, Protokoll, CSS nur aus Hex', async () => {
		const zuHell = await M.saveAkzent(who(P.verwaltungA), '#e55f22');
		expect(zuHell.ok).toBe(false);
		expect(await M.saveAkzent(who(P.verwaltungA), 'url(x)')).toMatchObject({ ok: false });
		expect(await M.saveAkzent(who(P.verwaltungA), '#2d5b9a')).toEqual({ ok: true });
		expect(await M.akzentStyle()).toMatch(/^:root\{[-a-z0-9:;#(),]+\}$/);
		// manipulierter Wert in der Datenbank wird nicht ausgegeben
		const { db } = dbm;
		await db.execute(
			sql`update app_setting set value = '{"farbe":"#2d5b9a;}body{display:none"}'::jsonb where key = 'branding.accent'`
		);
		expect(await M.loadAkzent()).toBeNull();
		await M.saveAkzent(who(P.verwaltungA), ''); // zurücksetzen, leert den Zwischenspeicher
		expect(await M.akzentStyle()).toBe('');
		const [log] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'settings.accent_color'`
		);
		expect(log.n).toBe(2);
	});

	it('Anmeldeseite (0.56.0): Texte speichern, Vorgabe, Grenzen, Mailadresse, Protokoll', async () => {
		expect(await M.anmeldeTexte()).toEqual(M.ANMELDUNG_VORGABE);
		expect(
			await M.saveAnmeldung(who(P.verwaltungA), {
				titel: ' Willkommen\u202e ',
				text: 'Zeile eins\nZeile zwei',
				kontakt: 'it@example.com'
			})
		).toEqual({ ok: true });
		const a = await M.loadAnmeldung();
		// Steuer- und Richtungszeichen entfernt, Umbruch zu Leerzeichen
		expect(a).toEqual({
			titel: 'Willkommen',
			text: 'Zeile eins Zeile zwei',
			kontakt: 'it@example.com'
		});
		expect(await M.anmeldeTexte()).toEqual(a);
		const zuLang = await M.saveAnmeldung(who(P.verwaltungA), {
			titel: 'x'.repeat(61),
			text: 'y'.repeat(241),
			kontakt: 'kein-mail'
		});
		expect(zuLang).toMatchObject({ ok: false });
		expect(Object.keys((zuLang as { errors: object }).errors).sort()).toEqual([
			'kontakt',
			'text',
			'titel'
		]);
		for (const kontakt of [
			'a<b>@x.de',
			'x?cc=evil@example.com',
			'x%0Abcc=y@example.com',
			'i\u200bt@example.com',
			'moc\u202e@example.com',
			'\u0456t@example.com'
		])
			expect(
				(await M.saveAnmeldung(who(P.verwaltungA), { titel: '', text: '', kontakt })).ok,
				kontakt
			).toBe(false);
		expect(
			(
				await M.saveAnmeldung(who(P.verwaltungA), {
					titel: 'Willkommen',
					text: '',
					kontakt: 'it.team+zugang@example.com'
				})
			).ok
		).toBe(true);
		// manipulierter Wert in der Datenbank fällt auf die Vorgabe bzw. ohne Kontakt zurück
		await dbm.db.execute(
			sql`update app_setting set value = '{"titel": 5, "kontakt": "javascript:alert(1)"}'::jsonb where key = 'branding.login'`
		);
		expect(await M.loadAnmeldung()).toEqual(M.ANMELDUNG_VORGABE);
		// alles leer: Eintrag weg, Vorgabe gilt
		expect(await M.saveAnmeldung(who(P.verwaltungA), { titel: '', text: '', kontakt: '' })).toEqual(
			{ ok: true }
		);
		const [{ n }] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from app_setting where key = 'branding.login'`
		);
		expect(n).toBe(0);
		const log = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'settings.login_texts'`
		);
		expect(log[0].n).toBe(3);
	});

	it('Name der Anwendung (0.58.0): speichern, Kurzname, Grenzen, Vorgabe, Protokoll', async () => {
		expect(await M.appName()).toEqual(M.APPNAME_VORGABE);
		expect(
			await M.saveAppName(who(P.verwaltungA), { name: ' Werk\u202ebank\n', kurz: '' })
		).toEqual({
			ok: true
		});
		// Steuer- und Richtungszeichen entfernt; Kurzname = Name
		expect(await M.appName()).toEqual({ name: 'Werk bank', kurz: 'Werk bank' });
		expect(
			await M.saveAppName(who(P.verwaltungA), { name: 'Anwendung für alle Fächer', kurz: 'Fächer' })
		).toEqual({ ok: true });
		expect(await M.appName()).toEqual({ name: 'Anwendung für alle Fächer', kurz: 'Fächer' });
		expect(await M.loadAppName()).toMatchObject({ gesetzt: true, kurz: 'Fächer' });
		const zuLang = await M.saveAppName(who(P.verwaltungA), {
			name: 'x'.repeat(31),
			kurz: 'y'.repeat(13)
		});
		expect(zuLang).toMatchObject({ ok: false });
		expect(Object.keys((zuLang as { errors: object }).errors).sort()).toEqual(['kurz', 'name']);
		expect((await M.saveAppName(who(P.verwaltungA), { name: '', kurz: 'Nur kurz' })).ok).toBe(
			false
		);
		// gestapelte Akzente werden auf zwei begrenzt, Kürzen nach Zeichengruppen
		expect(M.appNameAus({ name: 'a' + '\u0301'.repeat(29) + 'b' }).name).toBe(
			'\u00e1\u0301\u0301b'
		);
		expect(M.appNameAus({ name: 'Läger'.normalize('NFD').repeat(3) }).kurz).toBe(
			'LägerLägerLä'.normalize('NFC')
		);
		// ohne Kurzname wird der Name nach 12 Zeichen gekürzt
		expect(M.appNameAus({ name: 'Sehr langer Name', kurz: null })).toEqual({
			name: 'Sehr langer Name',
			kurz: 'Sehr langer'
		});
		// manipulierte Werte in der Datenbank
		for (const v of [null, [], { name: 5 }, { name: '' }, { name: '<b>' + 'A'.repeat(80) }])
			expect(M.appNameAus(v).name.length).toBeLessThanOrEqual(30);
		expect(M.appNameAus({ name: 7 })).toEqual(M.APPNAME_VORGABE);
		// leer: Eintrag weg, Vorgabe gilt
		expect(await M.saveAppName(who(P.verwaltungA), { name: '', kurz: '' })).toEqual({ ok: true });
		expect(await M.appName()).toEqual(M.APPNAME_VORGABE);
		const [log] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'settings.app_name'`
		);
		expect(log.n).toBe(3);
		const [d] = await dbm.db.execute<{ details: unknown }>(
			sql`select details from audit_log where action = 'settings.app_name' order by id desc limit 1 offset 1`
		);
		expect(d.details).toMatchObject({ name: 'Anwendung für alle Fächer', kurz: 'Fächer' });
	});
});
