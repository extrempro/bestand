import { sql, type SQL } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { APP_ROLE, db } from './index.ts';

/** Eigene Fehlermeldung ohne die Anweisung; gleichzeitige Starts versuchen es erneut. */
async function setRolePassword(statement: SQL) {
	for (let versuch = 1; ; versuch++) {
		try {
			await db.execute(statement);
			return;
		} catch (err) {
			const e = err as { code?: string; cause?: { code?: string } };
			const code = e.cause?.code ?? e.code ?? 'unbekannt';
			// XX000: „tuple concurrently updated“, eine andere Instanz startet gerade
			if (code !== 'XX000' || versuch >= 5)
				// eslint-disable-next-line preserve-caught-error -- Ursache enthielte die Anweisung
				throw new Error(`App-Rolle: Anmeldung nicht einrichtbar (Datenbank, Code ${code})`);
			await new Promise((r) => setTimeout(r, versuch * 200));
		}
	}
}

/**
 * Spielt ausstehende Migrationen aus ./drizzle ein und setzt danach das
 * Passwort der App-Rolle aus APP_DATABASE_PASSWORD. Läuft beim Start der
 * Anwendung (hooks.server.ts → init), damit nach einem Update nichts
 * weiter ausgeführt werden muss.
 */
export async function runMigrations(folder = process.env.MIGRATIONS_DIR ?? 'drizzle') {
	await migrate(db, { migrationsFolder: folder });

	const password = process.env.APP_DATABASE_PASSWORD;
	if (password) {
		// ALTER ROLE erlaubt keine Parameter; Literal sicher maskieren
		const literal = `'${password.replace(/'/g, "''")}'`;
		await setRolePassword(sql.raw(`ALTER ROLE ${APP_ROLE} LOGIN PASSWORD ${literal}`));
	}
}
