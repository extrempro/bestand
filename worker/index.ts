/**
 * Hintergrund-Worker (pg-boss, eigener Container): wiederkehrende Aufgaben.
 * - Aufräumen nach den Löschfristen, mit Abgleich der Konten mit Entra:
 *   täglich 03:17 Uhr (aufgaben.ts).
 * - Notfall-Export: täglich 02:47 Uhr und beim Start, wenn er für heute fehlt.
 * - Terminplan: jede Minute prüfen, ob ein Abruf fällig oder angefordert ist.
 * - Mindestbestand prüfen und Mails senden: jede Minute.
 * - Push für neue Benachrichtigungen senden: alle 5 Sekunden.
 * - Bilder verarbeiten (Fotos, Markierungen, Logo, Rückmeldungen): alle 2 Sekunden.
 * Jede Aufgabe meldet ihren Lauf (betrieb.ts) für die Verwaltung und `/health/betrieb`.
 *
 *   node worker/index.ts
 */
import { PgBoss } from 'pg-boss';
import { closeDb } from '../src/lib/server/db/index.ts';
import {
	getMapping,
	runDue,
	runProbeIfRequested,
	runImport
} from '../src/lib/server/terminplan/index.ts';
import { existsSync } from 'node:fs';
import { emergencyDoneToday, runEmergencyExport } from '../src/lib/server/export/notfall.ts';
import { aufraeumen } from './aufgaben.ts';
import { parseFiscalStart } from '../src/lib/server/loeschfrist.ts';
import { describeMailConfig, sendDue } from '../src/lib/server/mail.ts';
import { checkMinimum } from '../src/lib/server/mindestbestand.ts';
import { sendPending } from '../src/lib/server/push.ts';
import { processPending } from './bilder.ts';
import { processLogo } from './marke.ts';
import { processFeedbackImages } from './rueckmeldung.ts';
import { renderPendingMarks } from './markierung.ts';
import { laufMelden, workerGestartet, workerHerzschlag } from '../src/lib/server/betrieb.ts';
import paket from '../package.json' with { type: 'json' };

const url = process.env.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL ist nicht gesetzt');
	process.exit(1);
}

const boss = new PgBoss({ connectionString: url, schema: 'pgboss' });
boss.on('error', (err: unknown) => console.error('pg-boss:', err));

// Falsche Angabe zur Löschfrist sofort melden, nicht erst beim nächtlichen Aufräumen
const gj = parseFiscalStart(process.env.GESCHAEFTSJAHR_BEGINN);
console.log(
	`Löschfrist: Geschäftsjahr beginnt am ${String(gj.day).padStart(2, '0')}.${String(gj.month).padStart(2, '0')}.`
);
await boss.start();
await boss.createQueue('aufraeumen');
// Täglich 03:17 Uhr deutscher Zeit
await boss.schedule('aufraeumen', '17 3 * * *', null, { tz: 'Europe/Berlin' });
await boss.work('aufraeumen', async () => {
	try {
		const ergebnis = await aufraeumen();
		console.log('Aufräumen:', JSON.stringify(ergebnis));
		const f = ergebnis.fehlgeschlagen;
		await laufMelden('aufraeumen', f.length === 0, f.length ? `schritte:${f.length}` : null);
	} catch (e) {
		await laufMelden('aufraeumen', false, e instanceof Error ? e.name : null);
		throw e;
	}
});
const terminplanUrl = process.env.TERMINPLAN_URL?.trim();
if (terminplanUrl) {
	await boss.createQueue('terminplan', { policy: 'singleton' });
	await boss.schedule('terminplan', '* * * * *', null, { tz: 'Europe/Berlin' });
	await boss.work('terminplan', async () => {
		const cfg = { url: terminplanUrl, token: process.env.TERMINPLAN_TOKEN?.trim() || null };
		try {
			// Probeabruf aus der Verwaltung zuerst (übernimmt nichts)
			if (await runProbeIfRequested(cfg)) console.log('Terminplan: Probeabruf erledigt');
			// ohne Feldzuordnung kein Abruf und kein Fehlschlag: erst einrichten (seit 0.66.3)
			if (!(await getMapping())) return await laufMelden('terminplan', null);
			if (!(await runDue())) return await laufMelden('terminplan', null);
			const r = await runImport(cfg);
			console.log('Terminplan:', r.ok ? 'übernommen' : `nicht übernommen (${r.reason})`);
			await laufMelden('terminplan', r.ok, r.ok ? null : r.reason);
		} catch (e) {
			await laufMelden('terminplan', false, e instanceof Error ? e.name : null);
			throw e;
		}
	});
} else {
	console.log('Terminplan: TERMINPLAN_URL nicht gesetzt, kein Abruf.');
}
const notfallDir = process.env.NOTFALL_DIR?.trim();
if (notfallDir) {
	const notfall = async () => {
		try {
			const r = await runEmergencyExport(notfallDir);
			console.log('Notfall-Export:', JSON.stringify(r));
			if (r.skipped.length || r.future.length)
				console.error(
					'Notfall-Export: übersprungene Bereiche oder Ordner in der Zukunft',
					JSON.stringify(r)
				);
			const ok = !r.skipped.length && !r.future.length;
			await laufMelden(
				'notfall',
				ok,
				r.skipped.length ? 'bereiche_uebersprungen' : r.future.length ? 'ordner_in_zukunft' : null
			);
		} catch (e) {
			await laufMelden('notfall', false, e instanceof Error ? e.name : null);
			throw e;
		}
	};
	await boss.createQueue('notfall', { policy: 'singleton' });
	await boss.schedule('notfall', '47 2 * * *', null, { tz: 'Europe/Berlin' });
	await boss.work('notfall', notfall);
	// Fehlt die Abschlussmarke des Tages (erster Start, abgebrochener Lauf), gleich nachholen
	if (!existsSync(emergencyDoneToday(notfallDir))) await boss.send('notfall', null);
} else {
	console.log('Notfall-Export: NOTFALL_DIR nicht gesetzt, kein Export.');
}
// Fotos: kurz nach dem Hochladen verarbeiten (Abfrage alle 2 Sekunden)
let bilderLaufen = false;
const bilderTimer = setInterval(() => {
	if (bilderLaufen) return;
	bilderLaufen = true;
	processPending()
		// danach markierte Fassungen der Änderungsscheine (brauchen das fertige Original)
		.then(() => renderPendingMarks())
		.then(() => processLogo())
		.then(() => processFeedbackImages())
		.then(() => laufMelden('bilder', true))
		.catch((e: unknown) => {
			console.error('Bilder:', e instanceof Error ? e.name : '');
			return laufMelden('bilder', false, e instanceof Error ? e.name : null);
		})
		.finally(() => (bilderLaufen = false));
}, 2000);

// Push: ausstehende Benachrichtigungen senden (braucht ORIGIN für Links und VAPID)
// VAPID verlangt https (bzw. mailto); ohne https kein Push, statt Fehler beim Senden
const rawOrigin = process.env.ORIGIN?.trim();
const origin = rawOrigin?.startsWith('https://') ? rawOrigin : undefined;
let pushLaufen = false;
const pushTimer = origin
	? setInterval(() => {
			if (pushLaufen) return;
			pushLaufen = true;
			sendPending(origin)
				.then((r) => {
					if (r.sent || r.removed) console.log('Push:', JSON.stringify(r));
					return laufMelden('push', true);
				})
				.catch((e: unknown) => {
					console.error('Push:', e instanceof Error ? e.name : '');
					return laufMelden('push', false, e instanceof Error ? e.name : null);
				})
				.finally(() => (pushLaufen = false));
		}, 5000)
	: undefined;
if (!origin) console.log('Push: ORIGIN fehlt oder ist nicht https, kein Versand.');

// Mindestbestand prüfen und Mails senden (jede Minute). Ohne Einrichtung nur Hinweise in der App.
const { cfg: mail, message: mailStand } = describeMailConfig();
console.log(mailStand);
let mailLaufen = false;
const mailTimer = setInterval(() => {
	if (mailLaufen) return;
	mailLaufen = true;
	let fehler: string | null = null;
	checkMinimum(origin)
		.then((r) => {
			if (r.notified) console.log('Mindestbestand:', JSON.stringify(r));
		})
		.catch((e: unknown) => {
			fehler = e instanceof Error ? e.name : 'Fehler';
			console.error('Mindestbestand:', fehler);
		})
		.then(() => sendDue(mail))
		.then((r) => {
			if (r.sent || r.failed) console.log('Mail:', JSON.stringify(r));
		})
		.catch((e: unknown) => {
			fehler = e instanceof Error ? e.name : 'Fehler';
			console.error('Mail:', fehler);
		})
		.then(() => laufMelden('mail', fehler === null, fehler))
		.finally(() => (mailLaufen = false));
}, 60_000);
// Herzschlag eigenständig, damit eine hängende Aufgabe nicht den ganzen Worker als ausgefallen meldet
const herzTimer = setInterval(() => {
	workerHerzschlag().catch((e: unknown) =>
		console.error('Betrieb:', e instanceof Error ? e.name : '')
	);
}, 60_000);
await workerGestartet(paket.version, {
	aufraeumen: true,
	notfall: !!notfallDir,
	terminplan: !!terminplanUrl,
	mail: true,
	bilder: true,
	push: !!origin
});
console.log('Worker bereit.');

async function stop() {
	clearInterval(bilderTimer);
	clearInterval(pushTimer);
	clearInterval(mailTimer);
	clearInterval(herzTimer);
	await boss.stop({ graceful: true, timeout: 20_000 });
	await closeDb();
	process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
