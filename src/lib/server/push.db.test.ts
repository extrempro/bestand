/** Web-Push mit echter Datenbank: Prüfung der Anmeldung, Schlüssel, Bindung an die Sitzung, Versand. */
import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const P1 = '00000000-0000-4000-8000-0000000000c1';
const P2 = '00000000-0000-4000-8000-0000000000c2';
const ORIGIN = 'https://bestand.example.com';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

/** Gültige Schlüssel (Form wie vom Browser): P-256 unkomprimiert und 16 Byte Auth */
function keys() {
	const p = randomBytes(65);
	p[0] = 4;
	return { p256dh: p.toString('base64url'), auth: randomBytes(16).toString('base64url') };
}
const sub = (endpoint: string) => ({ endpoint, ...keys() });

describe.skipIf(!url)('Push', () => {
	let X: typeof import('./push.ts');
	let N: typeof import('./benachrichtigungen.ts');
	let dbm: typeof import('./db/index.ts');
	const count = async (personId: string) => (await X.devices(personId)).count;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('push');
		X = await import('./push.ts');
		N = await import('./benachrichtigungen.ts');
		dbm = await import('./db/index.ts');
		await dbm.db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P1}, 'a@example.com', 'Ina Beispiel', 'entra'), (${P2}, 'b@example.com', 'Max Muster', 'entra')`);
		await dbm.db.execute(sql`insert into session (id, person_id, auth_method, expires_at) values
			('sitzung-1', ${P1}, 'entra', now() + interval '1 hour')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('nur bekannte Push-Dienste, https, ohne Port und Zugangsdaten, Schlüssel in richtiger Länge', () => {
		const k = keys();
		const ok = (endpoint: string, kk = k) => X.validSubscription({ endpoint, ...kk });
		expect(ok('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
		expect(ok('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
		expect(ok('https://web.push.apple.com/QK')).toBe(true);
		expect(ok('https://db5p.notify.windows.com/w/?token=x')).toBe(true);
		for (const e of [
			'http://fcm.googleapis.com/x',
			'https://fcm.googleapis.com:8443/x',
			'https://user:pw@fcm.googleapis.com/x',
			'https://fcm.googleapis.com.example.com/x',
			'https://example.com/x',
			'https://127.0.0.1/x',
			'https://localhost/x',
			'https://evil.notify.windows.com.example.com/x',
			'https://a.b.push.apple.com/x',
			'https://api.push.apple.com/x',
			'https://xn--pple-43d.notify.windows.com/x',
			'https://-.notify.windows.com/x',
			// Varianten derselben Adresse (nur Normalform zählt)
			'https://FCM.googleapis.com/fcm/send/abc',
			'https://fcm.googleapis.com:443/fcm/send/abc',
			'https://fcm.googleapis.com/fcm/../fcm/send/abc',
			'https:fcm.googleapis.com/fcm/send/abc',
			' https://fcm.googleapis.com/fcm/send/abc',
			'https://fcm.googleapis.com/fcm/send/a\nbc',
			'https://ｆｃｍ.googleapis.com/fcm/send/abc',
			'not a url',
			`https://fcm.googleapis.com/${'x'.repeat(1000)}`
		])
			expect(ok(e), e).toBe(false);
		expect(ok('https://fcm.googleapis.com/x', { ...k, auth: 'kurz' })).toBe(false);
		expect(
			ok('https://fcm.googleapis.com/x', {
				...k,
				p256dh: Buffer.alloc(65, 5).toString('base64url')
			})
		).toBe(false);
		expect(ok('https://fcm.googleapis.com/x', { ...k, p256dh: k.p256dh + '=' })).toBe(false);
	});

	it('VAPID-Schlüssel einmal erzeugt, privat verschlüsselt gespeichert', async () => {
		const a = await X.vapidKeys();
		const [row] = (await dbm.db.execute(
			sql`select value from app_setting where key = 'push.vapid'`
		)) as unknown as {
			value: { publicKey: string; privateEnc: string };
		}[];
		expect(row.value.publicKey).toBe(a.publicKey);
		expect(row.value.privateEnc).toMatch(/^v1\./);
		expect(JSON.stringify(row.value)).not.toContain(a.privateKey);
	});

	it('„bis zum Abmelden“ verschwindet mit der Sitzung; dasselbe Gerät geht an die neue Person über; höchstens 10', async () => {
		expect(
			await X.subscribe(who(P1), 'sitzung-1', sub('https://fcm.googleapis.com/fcm/send/geteilt'))
		).toBe('ok');
		expect(await X.devices(P1, 'https://fcm.googleapis.com/fcm/send/geteilt')).toEqual({
			count: 1,
			thisDevice: 'sitzung'
		});
		await dbm.db.execute(sql`delete from session where id = 'sitzung-1'`);
		expect(await count(P1)).toBe(0);
		// Gerät meldet sich für P1 dauerhaft an, dann am selben Gerät (gleiche Schlüssel) für P2
		const handy = sub('https://fcm.googleapis.com/fcm/send/handy');
		await X.subscribe(who(P1), null, handy);
		// nur die Adresse zu kennen reicht nicht für eine Übernahme
		expect(await X.subscribe(who(P2), null, sub('https://fcm.googleapis.com/fcm/send/handy'))).toBe(
			'fremd'
		);
		expect(await count(P1)).toBe(1);
		expect(await X.subscribe(who(P2), null, handy)).toBe('ok');
		expect(await count(P1)).toBe(0);
		expect(await X.devices(P2, 'https://fcm.googleapis.com/fcm/send/handy')).toEqual({
			count: 1,
			thisDevice: 'dauerhaft'
		});
		for (let i = 0; i < 12; i++)
			await X.subscribe(who(P1), null, sub(`https://fcm.googleapis.com/fcm/send/g${i}`));
		expect(await count(P1)).toBe(X.MAX_DEVICES);
		expect(await X.subscribe(who(P1), null, sub('https://example.com/x'))).toBe('ungueltig');
		// Abmelden nur eigene Geräte
		await X.unsubscribe(who(P1), 'https://fcm.googleapis.com/fcm/send/handy');
		expect(await count(P2)).toBe(1);
		expect(await X.unsubscribeAll(who(P1))).toBe(X.MAX_DEVICES);
	});

	it('Versand: einmal je Hinweis, wieder nach Auffrischen; 410 entfernt, Fehler zählen; nicht gelesene, nicht zu alte', async () => {
		await X.subscribe(who(P1), null, sub('https://fcm.googleapis.com/fcm/send/eins'));
		await X.subscribe(who(P1), null, sub('https://updates.push.services.mozilla.com/wpush/v2/weg'));
		await X.subscribe(who(P1), null, sub('https://web.push.apple.com/kaputt'));
		const gesendet: { endpoint: string; body: string; ttl?: number }[] = [];
		const send = async (s: { endpoint: string }, body: string, opts: { TTL?: number }) => {
			if (s.endpoint.includes('/weg')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
			if (s.endpoint.includes('/kaputt'))
				throw Object.assign(new Error('Server'), { statusCode: 500 });
			gesendet.push({ endpoint: s.endpoint, body, ttl: opts.TTL });
		};
		await N.notify([P1], {
			areaId: null,
			kind: 'x',
			label: 'Neuigkeiten zu Transport 7',
			link: '/bereich/bereich-a/transporte/1'
		});
		const r = await X.sendPending(ORIGIN, send);
		expect(r).toEqual({ sent: 1, removed: 1 });
		expect(gesendet).toHaveLength(1);
		expect(JSON.parse(gesendet[0].body)).toEqual({
			web_push: 8030,
			notification: {
				title: 'Bestand',
				body: 'Neuigkeiten zu Transport 7',
				navigate: 'https://bestand.example.com/bereich/bereich-a/transporte/1',
				lang: 'de',
				tag: '/bereich/bereich-a/transporte/1'
			}
		});
		expect(gesendet[0].ttl).toBe(86400);
		// nicht noch einmal
		expect(await X.sendPending(ORIGIN, send)).toEqual({ sent: 0, removed: 0 });
		// Auffrischen derselben Seite: wieder senden
		await N.notify([P1], {
			areaId: null,
			kind: 'x',
			label: 'Neuigkeiten zu Transport 7',
			link: '/bereich/bereich-a/transporte/1'
		});
		expect((await X.sendPending(ORIGIN, send)).sent).toBe(1);
		// gelesene und zu alte nicht
		await N.notify([P1], { areaId: null, kind: 'x', label: 'Alt', link: '/benachrichtigungen' });
		await dbm.db.execute(
			sql`update notification set created_at = now() - interval '2 days' where label = 'Alt'`
		);
		await N.notify([P1], { areaId: null, kind: 'x', label: 'Gelesen', link: '/bereich/bereich-a' });
		await N.markAllRead(P1);
		expect((await X.sendPending(ORIGIN, send)).sent).toBe(0);
		// nach 5 Fehlern wird das kaputte Gerät entfernt
		for (let i = 0; i < 5; i++) {
			await N.notify([P1], {
				areaId: null,
				kind: 'x',
				label: `Neu ${i}`,
				link: `/bereich/bereich-a/transporte/${i + 10}`
			});
			await X.sendPending(ORIGIN, send);
		}
		expect((await X.devices(P1, 'https://web.push.apple.com/kaputt')).thisDevice).toBeNull();
		expect(await count(P1)).toBe(1);
	});

	it('App-Rolle hat keinen Zugriff auf Push-Anmeldungen', async () => {
		await expect(
			dbm.scoped(P1, (tx) => tx.execute(sql`select * from push_subscription`))
		).rejects.toThrow();
	});

	it('Nachprüfung 3b: abgelaufene Sitzung, gesperrte Person, eigene Fehler, gelöschtes Gerät im Stapel', async () => {
		await dbm.db.execute(sql`delete from push_subscription`);
		await N.markAllRead(P1);
		await N.markAllRead(P2);
		const gesendet: string[] = [];
		const ok = async (s: { endpoint: string }) => {
			gesendet.push(s.endpoint);
		};
		// „bis zum Abmelden“ endet mit Ablauf der Sitzung (ohne Abmelden)
		await dbm.db.execute(sql`insert into session (id, person_id, auth_method, expires_at) values
			('sitzung-2', ${P2}, 'entra', now() + interval '4 hours')`);
		await X.subscribe(who(P2), 'sitzung-2', sub('https://fcm.googleapis.com/fcm/send/abgelaufen'));
		await dbm.db.execute(
			sql`update session set last_active_at = now() - interval '9 hours' where id = 'sitzung-2'`
		);
		await N.notify([P2], { areaId: null, kind: 'x', label: 'A', link: '/bereich/a1' });
		expect(await X.sendPending(ORIGIN, ok)).toEqual({ sent: 0, removed: 0 });
		expect(await count(P2)).toBe(0);
		// gesperrte Person bekommt nichts; Aufräumen entfernt ihre Geräte
		await X.subscribe(who(P2), null, sub('https://fcm.googleapis.com/fcm/send/gesperrt'));
		await dbm.db.execute(sql`update person set status = 'disabled' where id = ${P2}`);
		await N.notify([P2], { areaId: null, kind: 'x', label: 'B', link: '/bereich/a2' });
		expect((await X.sendPending(ORIGIN, ok)).sent).toBe(0);
		expect(await X.deleteStaleSubscriptions()).toBe(1);
		await dbm.db.execute(sql`update person set status = 'active' where id = ${P2}`);
		// eigener Fehler (ohne Antwort des Dienstes): Gerät bleibt, Hinweis bleibt ausstehend
		await X.subscribe(who(P1), null, sub('https://fcm.googleapis.com/fcm/send/netz'));
		await N.notify([P1], { areaId: null, kind: 'x', label: 'C', link: '/bereich/a3' });
		const netz = async () => {
			throw new Error('getaddrinfo ENOTFOUND');
		};
		expect(await X.sendPending(ORIGIN, netz)).toEqual({ sent: 0, removed: 0 });
		const [f] = (await dbm.db.execute(sql`select failures from push_subscription`)) as unknown as {
			failures: number;
		}[];
		expect(f.failures).toBe(0);
		expect((await X.sendPending(ORIGIN, ok)).sent).toBe(1);
		// gelöschtes Gerät wird im selben Stapel nicht weiter beschickt
		await dbm.db.execute(sql`update push_subscription set failures = 4`);
		for (const l of ['/bereich/a4', '/bereich/a5', '/bereich/a6'])
			await N.notify([P1], { areaId: null, kind: 'x', label: 'D', link: l });
		let versuche = 0;
		const kaputt = async () => {
			versuche++;
			throw Object.assign(new Error('Server'), { statusCode: 500 });
		};
		expect(await X.sendPending(ORIGIN, kaputt)).toEqual({ sent: 0, removed: 1 });
		expect(versuche).toBe(1);
		expect(await count(P1)).toBe(0);
		// lange ohne Erfolg: Aufräumen
		await X.subscribe(who(P1), null, sub('https://fcm.googleapis.com/fcm/send/alt'));
		await dbm.db.execute(
			sql`update push_subscription set created_at = now() - interval '200 days'`
		);
		expect(await X.deleteStaleSubscriptions()).toBe(1);
	});
});
