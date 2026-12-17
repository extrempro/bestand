/** Darstellung mit echter Datenbank: nur eigene Person, nur bekannte Werte, Prüfregel. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const INA = '00000000-0000-4000-8000-0000000000c1';
const MAX = '00000000-0000-4000-8000-0000000000c2';

describe.skipIf(!url)('Darstellung', () => {
	let D: typeof import('./darstellung.ts');
	let dbm: typeof import('./db/index.ts');
	const wert = async (id: string) =>
		(await dbm.db.execute(sql`select appearance from person where id = ${id}`))[0].appearance;

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('darstellung');
		D = await import('./darstellung.ts');
		dbm = await import('./db/index.ts');
		await dbm.db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${INA}, 'ina@example.com', 'Ina Beispiel', 'entra'), (${MAX}, 'max@example.com', 'Max Muster', 'entra')`);
	});
	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Vorgabe automatisch; ändert nur die eigene Person', async () => {
		expect(await wert(INA)).toBe('auto');
		expect(await D.setzeDarstellung(INA, 'dunkel')).toBe(true);
		expect(await wert(INA)).toBe('dunkel');
		expect(await wert(MAX)).toBe('auto');
	});

	it('nur bekannte Werte; Prüfregel der Datenbank', async () => {
		expect(await D.setzeDarstellung(INA, 'lila')).toBe(false);
		expect(await D.setzeDarstellung(INA, ['hell'])).toBe(false);
		expect(await wert(INA)).toBe('dunkel');
		await expect(
			dbm.db.execute(sql`update person set appearance = 'lila' where id = ${INA}`)
		).rejects.toThrow();
	});
});
