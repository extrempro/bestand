/** Sitzungen mit echter Datenbank (TEST_DATABASE_URL). */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
// In der CI nie still überspringen
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

describe.skipIf(!url)('Sitzungen', () => {
	let s: typeof import('./session.ts');
	let dbm: typeof import('../db/index.ts');
	let schema: typeof import('../db/schema.ts');
	let personId: string;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('session');
		s = await import('./session.ts');
		dbm = await import('../db/index.ts');
		schema = await import('../db/schema.ts');
		const [p] = await dbm.db
			.insert(schema.persons)
			.values({ email: 'ina@example.com', displayName: 'Ina Beispiel', authSource: 'entra' })
			.returning({ id: schema.persons.id });
		personId = p.id;
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Token gilt; in der Datenbank steht nur der Hash', async () => {
		const { token } = await s.createSession(personId, 'entra', { ip: '192.0.2.5' });
		const v = await s.validateSession(token);
		expect(v?.person.id).toBe(personId);
		const rows = await dbm.db.select().from(schema.sessions);
		expect(rows.some((r) => r.id === token)).toBe(false);
		expect(rows[0].ipPrefix).toBe('192.0.2.0/24');
	});

	it('unbekannte und unförmige Token gelten nicht', async () => {
		expect(await s.validateSession('x'.repeat(43))).toBeNull();
		expect(await s.validateSession("' or 1=1 --")).toBeNull();
	});

	it('nach Inaktivität beendet (Notfallzugang nach 30 Minuten)', async () => {
		const { token } = await s.createSession(personId, 'local', {});
		await dbm.db
			.update(schema.sessions)
			.set({ lastActiveAt: new Date(Date.now() - 31 * 60 * 1000) })
			.where(eq(schema.sessions.id, s.hashToken(token)));
		expect(await s.validateSession(token)).toBeNull();
		const left = await dbm.db
			.select()
			.from(schema.sessions)
			.where(eq(schema.sessions.id, s.hashToken(token)));
		expect(left).toHaveLength(0);
	});

	it('Microsoft-Sitzung endet nach höchstens 12 Stunden', async () => {
		const vorher = Date.now();
		const { expiresAt } = await s.createSession(personId, 'entra', {});
		expect(expiresAt.getTime() - vorher).toBeLessThanOrEqual(12 * 60 * 60 * 1000 + 1000);
	});

	it('gesperrte Person: Sitzung gilt nicht mehr', async () => {
		const { token } = await s.createSession(personId, 'entra', {});
		await dbm.db
			.update(schema.persons)
			.set({ status: 'disabled' })
			.where(eq(schema.persons.id, personId));
		expect(await s.validateSession(token)).toBeNull();
		await dbm.db
			.update(schema.persons)
			.set({ status: 'active' })
			.where(eq(schema.persons.id, personId));
	});

	it('Aufräumen löscht abgelaufene Sitzungen', async () => {
		const { token } = await s.createSession(personId, 'entra', {});
		await dbm.db
			.update(schema.sessions)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(schema.sessions.id, s.hashToken(token)));
		expect(await s.deleteExpiredSessions()).toBeGreaterThanOrEqual(1);
	});
});
