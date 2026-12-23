/**
 * Wiederkehrende Aufgaben des Workers (Löschfristen, Spec Kap. 11).
 * Ohne Bezug zu SvelteKit, damit der Worker ohne Build läuft.
 */
import { gaesteAufraeumen } from '../src/lib/server/gaeste.ts';
import { entraAbgleich, faelligeKontenLoeschen } from '../src/lib/server/konten.ts';
import { lt, sql } from 'drizzle-orm';
import { deleteExpiredSessions } from '../src/lib/server/auth/session.ts';
import { deleteOldNotifications } from '../src/lib/server/benachrichtigungen.ts';
import { applyRetention } from '../src/lib/server/loeschfrist.ts';
import { deleteOldMails } from '../src/lib/server/mail.ts';
import { deleteStaleLists } from '../src/lib/server/merklisten.ts';
import { deleteStaleSubscriptions } from '../src/lib/server/push.ts';
import { abgelaufeneRollenEntfernen } from '../src/lib/server/personen.ts';
import { deleteOldFeedback } from '../src/lib/server/rueckmeldung.ts';
import { aufraeumenFeedbackImages } from './rueckmeldung.ts';
import { db } from '../src/lib/server/db/index.ts';
import { auditLog } from '../src/lib/server/db/schema.ts';
import { removeOrphans } from './bilder.ts';
import { aufraeumenLogo } from './marke.ts';

/** Protokolleinträge werden nach dieser Zeit gelöscht (docs/datenschutz.md). */
export const AUDIT_RETENTION_DAYS = 365;

/** Gescheiterte Schritte des laufenden Aufräumens (für die Betriebsansicht) */
let fehlgeschlagen: string[] = [];

/** Ein Schritt scheitert allein: die übrigen Löschfristen laufen weiter. */
async function schritt<T>(name: string, fn: () => Promise<T>, leer: T): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		fehlgeschlagen.push(name);
		console.error(
			`Aufräumen: Schritt „${name}“ fehlgeschlagen:`,
			err instanceof Error ? err.name : ''
		);
		return leer;
	}
}

export async function aufraeumen(): Promise<{
	sessions: number;
	rollen: number;
	gaeste: number;
	konten: number;
	audit: number;
	files: number;
	notifications: number;
	push: number;
	mails: number;
	lists: number;
	feedback: number;
	feedbackImages: number;
	history: number;
	logo: number;
	stichtag: string | null;
	fehlgeschlagen: string[];
}> {
	fehlgeschlagen = [];
	const sessions = await schritt('sessions', deleteExpiredSessions, 0);
	// abgelaufene Rollen gelten schon nicht mehr (RLS, Anmeldung); hier nur löschen und protokollieren
	const rollen = await schritt('rollen', abgelaufeneRollenEntfernen, 0);
	// Gäste mit beendetem Zugang: Sitzungen weg, alte Einladungen weg (seit 0.62.0)
	const gaeste = await schritt(
		'gaeste',
		async () => {
			const r = await gaesteAufraeumen();
			return r.sitzungen + r.einladungen;
		},
		0
	);
	// Konten löschen (seit 0.67.0): erst der Abgleich mit Entra, dann die fälligen. Misslingt
	// er, bleiben Konten stehen, die nur wegen Entra fällig wären.
	const entra = await schritt('entra', () => entraAbgleich(), null);
	const konten = await schritt('konten', () => faelligeKontenLoeschen(entra !== null), 0);
	const audit = await schritt(
		'audit',
		async () =>
			(
				await db
					.delete(auditLog)
					.where(lt(auditLog.at, sql`now() - ${`${AUDIT_RETENTION_DAYS} days`}::interval`))
			).count ?? 0,
		0
	);
	const files = await schritt('files', removeOrphans, 0);
	const logo = await schritt('logo', aufraeumenLogo, 0);
	const notifications = await schritt('notifications', deleteOldNotifications, 0);
	const push = await schritt('push', deleteStaleSubscriptions, 0);
	const mails = await schritt('mails', deleteOldMails, 0);
	const lists = await schritt('lists', deleteStaleLists, 0);
	const feedback = await schritt('feedback', deleteOldFeedback, 0);
	// danach die Bilder gelöschter Rückmeldungen (von Hand oder nach der Frist)
	const feedbackImages = await schritt('feedback_images', () => aufraeumenFeedbackImages(), 0);
	// Personenbezug im Verlauf nach zwei vollen Geschäftsjahren entfernen
	const r = await schritt('history', () => applyRetention(), null);
	const history = r
		? r.carrierMovements +
			r.itemEvents +
			r.stockEvents +
			r.transports +
			r.transportEvents +
			r.repairs +
			r.repairEvents
		: 0;
	return {
		sessions,
		rollen,
		gaeste,
		konten,
		audit,
		files,
		logo,
		notifications,
		push,
		mails,
		lists,
		feedback,
		feedbackImages,
		history,
		stichtag: r ? r.before.toISOString() : null,
		fehlgeschlagen
	};
}
