/**
 * Konten löschen (seit 0.67.0, docs/datenschutz.md).
 *
 * Der Worker löscht täglich:
 *  - Gäste 30 Tage nach dem Ende ihres Zugangs,
 *  - gesperrte Personen 6 Monate nach dem Sperren,
 *  - Personen, die es in Entra nicht mehr gibt, 6 Monate nachdem das auffiel.
 * System-Admins können solche Konten früher von Hand löschen.
 *
 * Verlauf und Protokoll bleiben; alle Einträge gelöschter Personen zeigen auf denselben
 * Platzhalter („Gelöschte Person“, ohne Nummer), damit sie sich nicht mehr zuordnen lassen.
 * Alles über die Besitzer-Verbindung; das Recht prüft die Route.
 */
import { and, eq, isNotNull, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { ipPrefix } from './net.ts';
import { audit } from './audit.ts';
import { fehlendeKonten } from './auth/entra.ts';
import { db } from './db/index.ts';
import {
	appSettings,
	areaRoleMappings,
	auditLog,
	carrierMovements,
	feedback,
	itemEvents,
	mailOutbox,
	notifications,
	persons,
	repairEvents,
	repairOrders,
	stockEvents,
	transportEvents,
	transports
} from './db/schema.ts';
import { GELOESCHT_ID, uuidOk, type Ergebnis, type Who } from './personen.ts';

export const GAST_TAGE = 30;
export const KONTO_MONATE = 6;
export const GELOESCHT_NAME = 'Gelöschte Person';

export type Grund = 'gast' | 'gesperrt' | 'entra';

/** Gelöschte Konten lassen sich in Entra 30 Tage lang mit derselben Objekt-ID wiederherstellen. */
export const ENTRA_ENDGUELTIG_TAGE = 31;

const KEINE_GRUPPEN = sql`not exists (select 1 from ${areaRoleMappings})`;

/**
 * Mit dem Konto fällt auch die Sperre weg. Solange Rollen noch aus Entra-Gruppen kommen,
 * könnte sich eine gesperrte Person danach neu anmelden; dann bleibt ihr Konto stehen.
 */
const SPERRE_ENTBEHRLICH = sql`(${persons.authSource}::text = 'gast' or ${KEINE_GRUPPEN})`;

/** Nie löschen: Notfallzugang und der Platzhalter selbst */
const LOESCHBAR = sql`${persons.authSource}::text <> 'local' and ${persons.id} <> ${GELOESCHT_ID}`;

const FAELLIG: Record<Grund, SQL> = {
	// gesperrte Gäste erst mit der Sperre (sonst könnte sie jede Bereichsverwaltung neu einladen)
	gast: sql`(${persons.authSource}::text = 'gast' and ${persons.status} = 'active' and ${persons.accessUntil} < now() - make_interval(days => ${GAST_TAGE}))`,
	gesperrt: sql`(${persons.status} = 'disabled' and ${persons.disabledAt} < now() - make_interval(months => ${KONTO_MONATE}) and ${SPERRE_ENTBEHRLICH})`,
	entra: sql`(${persons.authSource}::text = 'entra' and ${persons.entraMissingSince} < now() - make_interval(months => ${KONTO_MONATE}))`
};

/**
 * Von Hand: Gast mit beendetem Zugang oder gesperrte Person, deren Sperre entbehrlich ist.
 * „Fehlt in Entra“ allein genügt nicht (eine falsche Antwort träfe sonst Aktive).
 */
const VON_HAND = sql`((${persons.authSource}::text = 'gast' and ${persons.accessUntil} <= now())
	or (${persons.status} = 'disabled' and (${SPERRE_ENTBEHRLICH}
		or ${persons.entraMissingSince} < now() - make_interval(days => ${ENTRA_ENDGUELTIG_TAGE}))))`;

/**
 * Ein Konto löschen. `bedingung` wird unter Sperre der Zeile noch einmal geprüft (sonst träfe
 * es jemanden, der gerade entsperrt oder neu eingeladen wurde). false = nichts gelöscht.
 */
async function loeschen(
	personId: string,
	bedingung: SQL,
	protokoll: { grund: Grund | 'hand'; who?: Who }
): Promise<boolean> {
	return db.transaction(async (tx) => {
		// nacheinander: gekreuzte Einträge zweier Personen verklemmten sich sonst
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext('konto-loeschen'))`);
		const [p] = await tx
			.select({ mail: persons.email })
			.from(persons)
			.where(and(eq(persons.id, personId), LOESCHBAR, bedingung))
			.for('update');
		if (!p) return false;
		await tx
			.insert(persons)
			.values({
				id: GELOESCHT_ID,
				email: 'geloescht@invalid',
				displayName: GELOESCHT_NAME,
				authSource: 'local',
				status: 'disabled'
			})
			.onConflictDoNothing();

		// Namen in Verlauf, Protokoll und Rückmeldungen auf den Platzhalter
		const umhaengen = (tabelle: PgTable, spalte: AnyPgColumn, feld: string) =>
			tx
				.update(tabelle)
				.set({ [feld]: GELOESCHT_ID })
				.where(eq(spalte, personId));
		await umhaengen(carrierMovements, carrierMovements.personId, 'personId');
		await umhaengen(itemEvents, itemEvents.personId, 'personId');
		await umhaengen(stockEvents, stockEvents.personId, 'personId');
		await umhaengen(transports, transports.requestedBy, 'requestedBy');
		await umhaengen(transportEvents, transportEvents.personId, 'personId');
		await umhaengen(repairOrders, repairOrders.createdBy, 'createdBy');
		await umhaengen(repairEvents, repairEvents.personId, 'personId');
		await umhaengen(feedback, feedback.personId, 'personId');
		await umhaengen(auditLog, auditLog.actorId, 'actorId');
		// betroffene Person: sonst ließen sich ihre Einträge über die Kennung weiter verknüpfen
		await tx
			.update(auditLog)
			.set({ entityId: GELOESCHT_ID })
			.where(and(eq(auditLog.entityType, 'person'), eq(auditLog.entityId, personId)));
		await tx
			.update(auditLog)
			.set({ details: sql`${auditLog.details} - 'mail'` })
			.where(
				and(
					isNotNull(auditLog.details),
					sql`lower(${auditLog.details}->>'mail') = lower(${p.mail})`
				)
			);

		// ohne Fremdschlüssel auf die Person
		await tx
			.update(appSettings)
			.set({ updatedBy: null })
			.where(eq(appSettings.updatedBy, personId));
		await tx.delete(mailOutbox).where(sql`lower(${mailOutbox.toAddress}) = lower(${p.mail})`);
		await tx
			.delete(notifications)
			.where(eq(notifications.link, `/verwaltung/personen/${personId}`));

		// Sitzungen, Rollen, Zugangsdaten, Einladungen, Push, Merklisten und eigene
		// Benachrichtigungen löscht die Datenbank mit (on delete cascade)
		await tx.delete(persons).where(eq(persons.id, personId));
		// in derselben Transaktion: kein Löschen ohne Eintrag
		await tx.insert(auditLog).values({
			category: 'security',
			action: 'person.deleted',
			actorId: protokoll.who?.personId ?? null,
			entityType: 'person',
			entityId: GELOESCHT_ID,
			details: { grund: protokoll.grund },
			ipPrefix: ipPrefix(protokoll.who?.ip)
		});
		return true;
	});
}

/** Von Hand löschen (nur System-Admins). */
export async function kontoLoeschen(who: Who, personId: string): Promise<Ergebnis> {
	if (!uuidOk(personId) || personId === GELOESCHT_ID)
		return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	if (personId === who.personId)
		return { ok: false, fehler: 'Dich selbst kannst du nicht löschen.' };
	if (await loeschen(personId, VON_HAND, { grund: 'hand', who })) return { ok: true, personId };
	const stand = await kontoStand(personId);
	if (!stand) return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	return {
		ok: false,
		fehler: stand.sperreNoetig
			? `Das Konto lässt sich erst löschen, wenn keine Rollen mehr aus Entra-Gruppen kommen oder es seit ${ENTRA_ENDGUELTIG_TAGE} Tagen in Entra fehlt. Sonst könnte sich die Person danach wieder anmelden.`
			: 'Löschen geht erst, wenn die Person gesperrt ist oder ihr Zugang beendet ist.'
	};
}

export interface KontoStand {
	/** lässt sich jetzt von Hand löschen */
	loeschbar: boolean;
	/** gesperrt, aber die Sperre wird noch gebraucht (Rollen aus Entra-Gruppen) */
	sperreNoetig: boolean;
	/** in Entra nicht mehr vorhanden */
	fehltInEntra: boolean;
	/** ab dann löscht der Worker das Konto */
	loeschungAb: Date | null;
}

/** Für die Seite der Person: Lässt sich das Konto löschen, und wann geschieht es von selbst? */
export async function kontoStand(personId: string): Promise<KontoStand | null> {
	if (!uuidOk(personId)) return null;
	const [r] = await db
		.select({
			loeschbar: sql<boolean>`coalesce(${LOESCHBAR} and ${VON_HAND}, false)`,
			sperreNoetig: sql<boolean>`(${persons.authSource}::text = 'entra' and ${persons.status} = 'disabled' and not ${SPERRE_ENTBEHRLICH})`,
			fehltInEntra: sql<boolean>`(${persons.entraMissingSince} is not null)`,
			loeschungAb: sql<string | null>`case when ${LOESCHBAR} then least(
				case when ${persons.authSource}::text = 'gast' and ${persons.status} = 'active' and ${persons.accessUntil} <= now()
					then ${persons.accessUntil} + make_interval(days => ${GAST_TAGE}) end,
				case when ${persons.status} = 'disabled' and ${SPERRE_ENTBEHRLICH}
					then ${persons.disabledAt} + make_interval(months => ${KONTO_MONATE}) end,
				${persons.entraMissingSince} + make_interval(months => ${KONTO_MONATE})) end`
		})
		.from(persons)
		.where(eq(persons.id, personId));
	return r ? { ...r, loeschungAb: r.loeschungAb ? new Date(r.loeschungAb) : null } : null;
}

/**
 * Worker, täglich: Welche Konten gibt es in Entra nicht mehr? Setzt oder löscht nur den
 * Zeitpunkt; bei einem Fehler bleibt alles, wie es ist. null = Entra nicht eingerichtet.
 */
export async function entraAbgleich(
	suche: (oids: string[]) => Promise<Set<string> | null> = fehlendeKonten
): Promise<{ geprueft: number; fehlen: number } | null> {
	const beginn = new Date();
	const rows = await db
		.select({ id: persons.id, oid: persons.entraOid, seit: persons.entraMissingSince })
		.from(persons)
		.where(and(eq(persons.authSource, 'entra'), isNotNull(persons.entraOid)));
	if (!rows.length) return { geprueft: 0, fehlen: 0 };
	const fehlen = await suche(rows.map((r) => r.oid!));
	if (!fehlen) return null;
	// Niemand mehr da: eher ein falsches Verzeichnis als lauter gelöschte Konten
	if (fehlen.size >= rows.length) throw new Error('Entra kennt keines der Konten');
	for (const r of rows) {
		const fehlt = fehlen.has(r.oid!);
		if (fehlt === (r.seit !== null)) continue;
		const [geaendert] = await db
			.update(persons)
			.set({ entraMissingSince: fehlt ? new Date() : null })
			.where(
				and(
					eq(persons.id, r.id),
					// während des Abgleichs angemeldet: das Konto gibt es
					fehlt ? or(isNull(persons.lastLoginAt), lt(persons.lastLoginAt, beginn)) : undefined
				)
			)
			.returning({ id: persons.id });
		if (fehlt && geaendert)
			await audit({
				category: 'security',
				action: 'person.entra_missing',
				entityType: 'person',
				entityId: r.id
			});
	}
	return { geprueft: rows.length, fehlen: fehlen.size };
}

/**
 * Worker, täglich: fällige Konten löschen. `entraGeprueft`: Der Abgleich ist in diesem Lauf
 * gelungen; ohne ihn löscht niemand wegen eines fehlenden Kontos in Entra.
 */
export async function faelligeKontenLoeschen(entraGeprueft: boolean): Promise<number> {
	const gruende: Grund[] = entraGeprueft ? ['gast', 'gesperrt', 'entra'] : ['gast', 'gesperrt'];
	let n = 0;
	let fehler = 0;
	for (const grund of gruende) {
		const rows = await db
			.select({ id: persons.id })
			.from(persons)
			.where(and(LOESCHBAR, FAELLIG[grund]));
		for (const r of rows) {
			// ein Konto, das sich nicht löschen lässt, hält die übrigen nicht auf
			try {
				if (await loeschen(r.id, FAELLIG[grund], { grund })) n++;
			} catch (e) {
				fehler++;
				console.error('Konto löschen fehlgeschlagen:', e instanceof Error ? e.name : '');
			}
		}
	}
	if (fehler) throw new Error(`${fehler} Konten nicht gelöscht`);
	return n;
}
