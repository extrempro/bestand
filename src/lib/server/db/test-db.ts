/**
 * Hilfen für Tests mit echter Datenbank (*.db.test.ts). Vitest führt Dateien
 * parallel aus: Jede Testdatei nutzt deshalb eine eigene Datenbank im selben
 * Cluster, und das Anlegen der gemeinsamen Rolle bestand_app wird bei einem
 * Wettlauf wiederholt.
 */
import postgres from 'postgres';

/** Legt <db>_<suffix> neu an und gibt die Adresse zurück. */
export async function freshDatabase(baseUrl: string, suffix: string): Promise<string> {
	const url = new URL(baseUrl);
	const name = `${url.pathname.slice(1)}_${suffix}`.replace(/[^a-z0-9_]/gi, '_');
	const admin = postgres(baseUrl, { max: 1, onnotice: () => {} });
	try {
		await admin.unsafe(`drop database if exists "${name}" with (force)`);
		await admin.unsafe(`create database "${name}"`);
		// Wie im Betrieb (docker-compose.yml): PUBLIC darf nicht verbinden
		await admin.unsafe(`revoke all on database "${name}" from public`);
	} finally {
		await admin.end();
	}
	url.pathname = `/${name}`;
	return url.toString();
}

export async function migrateWithRetry(run: () => Promise<void>, tries = 5): Promise<void> {
	for (let i = 1; ; i++) {
		try {
			return await run();
		} catch (err) {
			if (i >= tries) throw err;
			await new Promise((r) => setTimeout(r, 300 * i));
		}
	}
}

/**
 * Frische Test-Datenbank mit allen Migrationen. Setzt DATABASE_URL und
 * APP_DATABASE_PASSWORD für die Module dieser Testdatei (Vitest trennt die
 * Module je Datei). Vor dem ersten Import von db/index.ts aufrufen.
 */
export async function setupTestDatabase(suffix: string): Promise<void> {
	const base = process.env.TEST_DATABASE_URL;
	if (!base) throw new Error('TEST_DATABASE_URL fehlt');
	process.env.DATABASE_URL = await freshDatabase(base, suffix);
	process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
	process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
	const { runMigrations } = await import('./migrate.ts');
	await migrateWithRetry(() => runMigrations());
}
