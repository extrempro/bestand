/** Notfallzugang mit echter Datenbank (TEST_DATABASE_URL). */
import { generateHOTP } from '@oslojs/otp';
import { decodeBase32IgnorePadding } from '@oslojs/encoding';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
// In der CI nie still überspringen
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

describe.skipIf(!url)('Notfallzugang', () => {
	let local: typeof import('./local.ts');
	let dbm: typeof import('../db/index.ts');
	let schema: typeof import('../db/schema.ts');
	let zugang: Awaited<ReturnType<typeof import('./local.ts').setupEmergencyAdmin>>;
	const code = (offset = 0) =>
		generateHOTP(
			decodeBase32IgnorePadding(zugang.totpKey),
			BigInt(Math.floor(Date.now() / 1000 / 30) + offset),
			6
		);

	beforeAll(async () => {
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('local');
		local = await import('./local.ts');
		dbm = await import('../db/index.ts');
		schema = await import('../db/schema.ts');
		zugang = await local.setupEmergencyAdmin({
			loginName: 'notfall-a',
			email: 'notfall@example.com',
			displayName: 'Notfall A'
		});
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('legt einen System-Admin mit gehashtem Passwort und verschlüsseltem Schlüssel an', async () => {
		const [row] = await dbm.db
			.select()
			.from(schema.localCredentials)
			.where(eq(schema.localCredentials.loginName, 'notfall-a'));
		expect(row.passwordHash.startsWith('$argon2id$')).toBe(true);
		expect(row.totpKeyEnc.startsWith('v1.')).toBe(true);
		expect(row.totpKeyEnc).not.toContain(zugang.totpKey);
		const [p] = await dbm.db
			.select()
			.from(schema.persons)
			.where(eq(schema.persons.id, row.personId));
		expect(p.systemAdmin).toBe(true);
		expect(zugang.password.length).toBeGreaterThanOrEqual(24);
	});

	it('falscher Code, falsches Passwort und unbekannte Kennung: dieselbe Antwort', async () => {
		const falsch = code() === '000000' ? '111111' : '000000';
		expect(
			await local.localLogin({ loginName: 'notfall-a', password: zugang.password, code: falsch })
		).toEqual({ ok: false, reason: 'invalid' });
		expect(
			await local.localLogin({ loginName: 'notfall-a', password: 'falsch', code: code() })
		).toEqual({ ok: false, reason: 'invalid' });
		expect(await local.localLogin({ loginName: 'unbekannt', password: 'x', code: code() })).toEqual(
			{ ok: false, reason: 'invalid' }
		);
		expect(await local.localLogin({ loginName: '../x', password: 'x', code: code() })).toEqual({
			ok: false,
			reason: 'invalid'
		});
	});

	it('Protokoll: Kennung nur, wenn es den Notfallzugang gibt', async () => {
		expect(await local.kennungFuerProtokoll(' Notfall-A ')).toBe('notfall-a');
		expect(await local.kennungFuerProtokoll('mein-geheimes-passwort')).toBeNull();
		expect(await local.kennungFuerProtokoll("x' or '1'='1")).toBeNull();
		expect(await local.kennungFuerProtokoll('')).toBeNull();
	});

	it('richtige Angaben melden an; derselbe Code gilt nur einmal', async () => {
		const c = code();
		const ok = await local.localLogin({
			loginName: 'Notfall-A ',
			password: zugang.password,
			code: c
		});
		expect(ok.ok).toBe(true);
		expect(
			await local.localLogin({ loginName: 'notfall-a', password: zugang.password, code: c })
		).toEqual({ ok: false, reason: 'invalid' });
	});

	it('neu einrichten beendet Sitzungen; altes Passwort gilt nicht mehr', async () => {
		const alt = zugang;
		const { createSession } = await import('./session.ts');
		await createSession(alt.personId, 'local', {});
		zugang = await local.setupEmergencyAdmin({
			loginName: 'notfall-a',
			email: 'notfall@example.com',
			displayName: ''
		});
		expect(zugang.personId).toBe(alt.personId);
		const [{ n }] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from session`
		);
		expect(n).toBe(0);
		expect(
			(await local.localLogin({ loginName: 'notfall-a', password: alt.password, code: code() })).ok
		).toBe(false);
	});

	it('falscher ENCRYPTION_KEY: Anmeldung schlägt fehl und der Start meldet es', async () => {
		expect(await local.checkEmergencyKeys()).toBe(true);
		const richtig = process.env.ENCRYPTION_KEY;
		process.env.ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
		try {
			expect(await local.checkEmergencyKeys()).toBe(false);
			expect(
				await local.localLogin({ loginName: 'notfall-a', password: zugang.password, code: code() })
			).toEqual({ ok: false, reason: 'key_unreadable' });
		} finally {
			process.env.ENCRYPTION_KEY = richtig;
		}
	});

	it('gesperrte Konten melden nicht an', async () => {
		await dbm.db
			.update(schema.persons)
			.set({ status: 'disabled' })
			.where(eq(schema.persons.id, zugang.personId));
		expect(
			(await local.localLogin({ loginName: 'notfall-a', password: zugang.password, code: code() }))
				.ok
		).toBe(false);
	});
});
