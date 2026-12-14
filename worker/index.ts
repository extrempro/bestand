/**
 * Hintergrund-Worker (pg-boss, eigener Container): wiederkehrende Aufgaben.
 * Etappe 1a: tägliches Aufräumen (Sitzungen, Protokoll nach Frist).
 * Mails, PDF, Bilder, Erinnerungen und Notfall-Export folgen in späteren Etappen.
 *
 *   node worker/index.ts
 */
import { PgBoss } from 'pg-boss';
import { closeDb } from '../src/lib/server/db/index.ts';
import { aufraeumen } from './aufgaben.ts';

const url = process.env.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL ist nicht gesetzt');
	process.exit(1);
}

const boss = new PgBoss({ connectionString: url, schema: 'pgboss' });
boss.on('error', (err: unknown) => console.error('pg-boss:', err));

await boss.start();
await boss.createQueue('aufraeumen');
// Täglich 03:17 Uhr deutscher Zeit
await boss.schedule('aufraeumen', '17 3 * * *', null, { tz: 'Europe/Berlin' });
await boss.work('aufraeumen', async () => {
	const ergebnis = await aufraeumen();
	console.log('Aufräumen:', JSON.stringify(ergebnis));
});
console.log('Worker bereit.');

async function stop() {
	await boss.stop({ graceful: true, timeout: 20_000 });
	await closeDb();
	process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
