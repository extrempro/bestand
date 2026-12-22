/** Protokoll ohne Anmeldung: Kontingente (Notfallzugang eigenes, seit 0.66.1). */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

describe.skipIf(!url)('Protokoll ohne Anmeldung', () => {
	let A: typeof import('./audit.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('audit');
		A = await import('./audit.ts');
		dbm = await import('./db/index.ts');
	});
	afterAll(async () => {
		await dbm?.closeDb();
	});

	const zaehle = async (action: string) =>
		Number(
			(
				await dbm.db.execute<{ n: number }>(
					sql`select count(*)::int as n from audit_log where action = ${action}`
				)
			)[0].n
		);

	it('andere Fehlversuche verdrängen den Notfallzugang nicht', async () => {
		const absender = '192.0.2.0/24';
		for (let i = 0; i < 35; i++)
			await A.protokollOhneAnmeldung(absender, 'login.guest.failed', {}, '192.0.2.10');
		expect(await zaehle('login.guest.failed')).toBe(30);
		expect(await zaehle('audit.suppressed')).toBe(1);
		// Fehlversuche am Notfallzugang immer
		for (let i = 0; i < 25; i++)
			await A.protokollOhneAnmeldung(
				absender,
				'login.local.failed',
				{ kennung: null },
				'192.0.2.10'
			);
		expect(await zaehle('login.local.failed')).toBe(25);
		// gebremste Versuche: eigenes Kontingent, danach einmal vermerkt
		for (let i = 0; i < 25; i++)
			await A.protokollOhneAnmeldung(
				absender,
				'login.local.throttled',
				{ kennung: null },
				'192.0.2.10'
			);
		expect(await zaehle('login.local.throttled')).toBe(20);
		const [v] = await dbm.db.execute<{ nach: string }>(
			sql`select details->>'nach' as nach from audit_log where action = 'audit.suppressed' order by id desc limit 1`
		);
		expect(v.nach).toBe('login.local.throttled');
		expect(await zaehle('audit.suppressed')).toBe(2);
		// Rückhalt: mehr als 50 Fehlversuche werden zusammengefasst
		for (let i = 0; i < 30; i++)
			await A.protokollOhneAnmeldung(
				absender,
				'login.local.failed',
				{ kennung: null },
				'192.0.2.10'
			);
		expect(await zaehle('login.local.failed')).toBe(50);
		expect(await zaehle('audit.suppressed')).toBe(3);
	});
});
