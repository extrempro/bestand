/**
 * Zwei Verbindungen:
 *
 * - db: Besitzer der Datenbank (DATABASE_URL). Für Migrationen, Anmeldung,
 *   Sitzungen, Protokoll und Verwaltung über Bereichsgrenzen hinweg. Umgeht
 *   Row Level Security – Rechte werden dort im Code geprüft.
 * - scoped(): eingeschränkte Rolle bestand_app (APP_DATABASE_PASSWORD) für
 *   alle Bereichsdaten. Setzt die Person in der Transaktion; die Richtlinien
 *   in PostgreSQL trennen die Bereiche zusätzlich zum Code. Die Rolle hat
 *   keinen Zugriff auf Zugangsdaten, Sitzungen oder das Protokoll.
 *
 * Verbindungen entstehen erst beim ersten Zugriff, damit der Build ohne
 * Datenbank auskommt.
 */
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

export const APP_ROLE = 'bestand_app';

function ownerUrl(): string {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL ist nicht gesetzt');
	return url;
}

/** Adresse für die App-Rolle: gleiche Datenbank, anderer Benutzer. */
export function appUrl(): string | null {
	const password = process.env.APP_DATABASE_PASSWORD;
	if (!password) return null;
	const url = new URL(ownerUrl());
	url.username = APP_ROLE;
	url.password = password;
	return url.href;
}

function connect(url: string) {
	return drizzle(postgres(url, { max: 10, onnotice: () => {} }), { schema });
}

type Db = ReturnType<typeof connect>;

const opened: Db[] = [];

/** Alle Verbindungen schließen (Tests, geordnetes Herunterfahren). */
export async function closeDb(): Promise<void> {
	await Promise.all(opened.splice(0).map((d) => d.$client.end()));
}

function lazy(create: () => Db): Db {
	let instance: Db | undefined;
	return new Proxy({} as Db, {
		get(_target, prop) {
			if (!instance) {
				instance = create();
				opened.push(instance);
			}
			const value = Reflect.get(instance, prop, instance);
			return typeof value === 'function' ? value.bind(instance) : value;
		}
	});
}

export const db = lazy(() => connect(ownerUrl()));

const appDb = lazy(() => {
	const url = appUrl();
	// Ohne App-Rolle keine Bereichstrennung in der Datenbank: dann gar nicht
	// starten statt still ohne RLS weiterzuarbeiten (auch in der Entwicklung).
	if (!url) throw new Error('APP_DATABASE_PASSWORD ist nicht gesetzt');
	return connect(url);
});

export type ScopedTx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Führt Abfragen im Namen einer Person aus. Innerhalb von fn sehen die
 * Richtlinien app.person_id (nur für diese Transaktion).
 */
export function scoped<T>(personId: string, fn: (tx: ScopedTx) => Promise<T>): Promise<T> {
	return appDb.transaction(async (tx) => {
		await tx.execute(sql`select set_config('app.person_id', ${personId}, true)`);
		return fn(tx);
	});
}
