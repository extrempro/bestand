/**
 * Löschfrist für den Personenbezug im Verlauf (Spec Kap. 11, docs/datenschutz.md):
 * Nach dem Geschäftsjahr eines Eintrags und zwei weiteren vollen Geschäftsjahren
 * wird die Person entfernt; der Eintrag selbst bleibt (Anzeige „–“). Betrifft
 * Bewegungen der Träger, Verlauf der Teile und Mengenartikel sowie abgeschlossene
 * Transporte (erledigt, zurückgezogen) mit ihrem Verlauf. Läuft im Worker über
 * die Besitzer-Verbindung.
 */
import { and, inArray, isNotNull, lt } from 'drizzle-orm';
import { berlinToUtc } from '../terminplan.ts';
import { db } from './db/index.ts';
import {
	carrierMovements,
	itemEvents,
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
}

/** Personenbezug vor `before` entfernen (eine Transaktion). */
export async function anonymizeBefore(before: Date): Promise<Anonymized> {
	return db.transaction(async (tx) => {
		const cm = await tx
			.update(carrierMovements)
			.set({ personId: null })
			.where(and(isNotNull(carrierMovements.personId), lt(carrierMovements.at, before)))
			.returning({ id: carrierMovements.id });
		const ie = await tx
			.update(itemEvents)
			.set({ personId: null })
			.where(and(isNotNull(itemEvents.personId), lt(itemEvents.at, before)))
			.returning({ id: itemEvents.id });
		const se = await tx
			.update(stockEvents)
			.set({ personId: null })
			.where(and(isNotNull(stockEvents.personId), lt(stockEvents.at, before)))
			.returning({ id: stockEvents.id });
		// Nur abgeschlossene Transporte; offene behalten die anfragende Person
		const closed = tx
			.select({ id: transports.id })
			.from(transports)
			.where(
				and(inArray(transports.status, ['done', 'withdrawn']), lt(transports.updatedAt, before))
			);
		const te = await tx
			.update(transportEvents)
			.set({ personId: null })
			.where(and(isNotNull(transportEvents.personId), inArray(transportEvents.transportId, closed)))
			.returning({ id: transportEvents.id });
		const tr = await tx
			.update(transports)
			.set({ requestedBy: null })
			.where(
				and(
					isNotNull(transports.requestedBy),
					inArray(transports.status, ['done', 'withdrawn']),
					lt(transports.updatedAt, before)
				)
			)
			.returning({ id: transports.id });
		return {
			carrierMovements: cm.length,
			itemEvents: ie.length,
			stockEvents: se.length,
			transports: tr.length,
			transportEvents: te.length
		};
	});
}

/** Für den Worker: Frist aus der Umgebung, Stichtag heute. */
export async function applyRetention(now = new Date(), raw = process.env.GESCHAEFTSJAHR_BEGINN) {
	const before = cutoff(now, parseFiscalStart(raw));
	return { before, ...(await anonymizeBefore(before)) };
}
