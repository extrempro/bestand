/**
 * Löschfrist für den Personenbezug im Verlauf (Spec Kap. 11, docs/datenschutz.md):
 * Nach dem Geschäftsjahr eines Eintrags und zwei weiteren vollen Geschäftsjahren
 * wird die Person entfernt; der Eintrag selbst bleibt (Anzeige „–“). Betrifft
 * Bewegungen der Träger, Verlauf der Teile und Mengenartikel sowie Transporte und
 * Änderungsscheine mit ihrem Verlauf; bei beiden zählt die letzte Änderung, auch wenn sie
 * nie abgeschlossen wurden (seit 0.67.0). Läuft im Worker über
 * die Besitzer-Verbindung.
 */
import { and, inArray, isNotNull, lt } from 'drizzle-orm';
import { berlinToUtc } from '../terminplan.ts';
import { audit } from './audit.ts';
import { db } from './db/index.ts';
import {
	carrierMovements,
	itemEvents,
	repairEvents,
	repairOrderRecipients,
	repairOrders,
	repairRecipients,
	stockEvents,
	transportEvents,
	transports
} from './db/schema.ts';

/** Zwei volle Geschäftsjahre nach dem Geschäftsjahr des Eintrags */
export const KEEP_FISCAL_YEARS = 2;

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Beginn des Geschäftsjahres als „MM-TT“ (z. B. „01-01“); ohne Angabe 1. Januar. */
export function parseFiscalStart(raw: string | undefined): { month: number; day: number } {
	const v = raw?.trim() || '01-01';
	const m = /^(\d{2})-(\d{2})$/.exec(v);
	const month = m ? Number(m[1]) : 0;
	const day = m ? Number(m[2]) : 0;
	if (!m || month < 1 || month > 12 || day < 1 || day > DAYS[month - 1])
		throw new Error('GESCHAEFTSJAHR_BEGINN muss die Form MM-TT haben (z. B. 01-01, nicht 02-29)');
	return { month, day };
}

/** Beginn des Geschäftsjahres, in dem `now` liegt (Mitternacht Ortszeit) */
export function fiscalYearStart(now: Date, start: { month: number; day: number }): Date {
	const year = Number(now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }).slice(0, 4));
	const thisYear = berlinToUtc(year, start.month, start.day, 0, 0, 0);
	return now >= thisYear ? thisYear : berlinToUtc(year - 1, start.month, start.day, 0, 0, 0);
}

/** Einträge vor diesem Zeitpunkt verlieren den Personenbezug. */
export function cutoff(now: Date, start: { month: number; day: number }): Date {
	const current = fiscalYearStart(now, start);
	const year = Number(
		current.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }).slice(0, 4)
	);
	return berlinToUtc(year - KEEP_FISCAL_YEARS, start.month, start.day, 0, 0, 0);
}

export interface Anonymized {
	carrierMovements: number;
	itemEvents: number;
	stockEvents: number;
	transports: number;
	transportEvents: number;
	repairs: number;
	repairEvents: number;
}

/**
 * Personenbezug vor `before` entfernen. Je Tabelle eine Anweisung, gezählt
 * ohne die Zeilen zu laden (Speicher); wiederholbar, ein abgebrochener Lauf
 * wird am nächsten Tag fortgesetzt.
 */
export async function anonymizeBefore(before: Date): Promise<Anonymized> {
	const count = (r: unknown) => (r as { count?: number }).count ?? 0;
	const cm = await db
		.update(carrierMovements)
		.set({ personId: null })
		.where(and(isNotNull(carrierMovements.personId), lt(carrierMovements.at, before)));
	const ie = await db
		.update(itemEvents)
		.set({ personId: null })
		.where(and(isNotNull(itemEvents.personId), lt(itemEvents.at, before)));
	const se = await db
		.update(stockEvents)
		.set({ personId: null })
		.where(and(isNotNull(stockEvents.personId), lt(stockEvents.at, before)));
	// Transporte: es zählt die letzte Änderung (bei abgeschlossenen der Abschluss), nicht
	// das einzelne Ereignis; offene nach derselben Frist
	const tAlt = lt(transports.updatedAt, before);
	const te = await db
		.update(transportEvents)
		.set({ personId: null })
		.where(
			and(
				isNotNull(transportEvents.personId),
				inArray(
					transportEvents.transportId,
					db.select({ id: transports.id }).from(transports).where(tAlt)
				)
			)
		);
	const tr = await db
		.update(transports)
		.set({ requestedBy: null })
		.where(and(isNotNull(transports.requestedBy), tAlt));
	// Änderungsscheine: wie Transporte
	const rAlt = lt(repairOrders.updatedAt, before);
	const re = await db
		.update(repairEvents)
		.set({ personId: null })
		.where(
			and(
				isNotNull(repairEvents.personId),
				inArray(
					repairEvents.repairId,
					db.select({ id: repairOrders.id }).from(repairOrders).where(rAlt)
				)
			)
		);
	// gewählte Personen; Postfächer sind kein Personenbezug
	await db
		.delete(repairOrderRecipients)
		.where(
			and(
				inArray(
					repairOrderRecipients.repairId,
					db.select({ id: repairOrders.id }).from(repairOrders).where(rAlt)
				),
				inArray(
					repairOrderRecipients.recipientId,
					db
						.select({ id: repairRecipients.id })
						.from(repairRecipients)
						.where(isNotNull(repairRecipients.personId))
				)
			)
		);
	const ro = await db
		.update(repairOrders)
		.set({ createdBy: null })
		.where(and(isNotNull(repairOrders.createdBy), rAlt));
	return {
		repairs: count(ro),
		repairEvents: count(re),
		carrierMovements: count(cm),
		itemEvents: count(ie),
		stockEvents: count(se),
		transports: count(tr),
		transportEvents: count(te)
	};
}

/** Für den Worker: Frist aus der Umgebung, Stichtag heute. */
export async function applyRetention(now = new Date(), raw = process.env.GESCHAEFTSJAHR_BEGINN) {
	const before = cutoff(now, parseFiscalStart(raw));
	const r = await anonymizeBefore(before);
	// Nicht umkehrbar: je Lauf im Protokoll (nur Stichtag und Anzahlen)
	const total = Object.values(r).reduce((a, b) => a + b, 0);
	if (total > 0)
		await audit({
			category: 'admin',
			action: 'retention.history',
			entityType: 'history',
			details: { stichtag: before.toISOString(), ...r }
		});
	return { before, ...r };
}
