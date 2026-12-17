/** Führung mit echter Datenbank: nur eigene Person, Zeitpunkt bleibt beim ersten Mal. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const INA = '00000000-0000-4000-8000-0000000000c1';
const MAX = '00000000-0000-4000-8000-0000000000c2';

describe.skipIf(!url)('Führung', () => {
	let F: typeof import('./fuehrung.ts');
	let dbm: typeof import('./db/index.ts');
	const wann = async (id: string) =>
		(await dbm.db.execute(sql`select guided_at from person where id = ${id}`))[0].guided_at;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('fuehrung');
		F = await import('./fuehrung.ts');
		dbm = await import('./db/index.ts');
		await dbm.db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${INA}, 'ina@example.com', 'Ina Beispiel', 'entra'), (${MAX}, 'max@example.com', 'Max Muster', 'entra')`);
	});
	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('merkt nur die eigene Person, der erste Zeitpunkt bleibt', async () => {
		expect(await wann(INA)).toBeNull();
		await F.fuehrungGesehen(INA);
		const erst = await wann(INA);
		expect(erst).not.toBeNull();
		expect(await wann(MAX)).toBeNull();
		await F.fuehrungGesehen(INA);
		expect(String(await wann(INA))).toBe(String(erst));
	});
});
