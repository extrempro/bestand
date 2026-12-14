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

	it('nach fünf Fehlversuchen Wartezeit, auch mit richtigen Angaben', async () => {
		for (let i = 0; i < 5; i++) {
			await local.localLogin({ loginName: 'notfall-a', password: 'falsch', code: '123456' });
		}
		const r = await local.localLogin({
			loginName: 'notfall-a',
			password: zugang.password,
			code: code(1)
		});
		expect(r.ok).toBe(false);
		expect(r.ok === false && r.reason).toBe('wait');
	});

	it('neu einrichten setzt Zähler zurück, beendet Sitzungen; altes Passwort gilt nicht mehr', async () => {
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

	it('gesperrte Konten melden nicht an', async () => {
		await dbm.db
			.update(schema.persons)
			.set({ status: 'disabled' })
			.where(eq(schema.persons.id, zugang.personId));
		await dbm.db.update(schema.localCredentials).set({ failedAttempts: 0, lastFailedAt: null });
		expect(
			(await local.localLogin({ loginName: 'notfall-a', password: zugang.password, code: code() }))
				.ok
		).toBe(false);
	});
});
