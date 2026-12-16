/**
 * Stapler-Aufträge (Spec Kap. 6.4, Etappe 3c): aus bestätigten Transporten
 * (auch unter Vorbehalt) jede Träger-Zeile, die einen Träger aus dem Regal holt
 * (Ziel ist ein Ort, Träger steht im Fach) oder ins Regal bringt (Ziel „ins
 * Lager“). Erledigt wird eine Zeile über den Scan-Ablauf; sind alle Zeilen eines
 * Transports erledigt, ist der Transport erledigt und die anfragende Person
 * bekommt einen Hinweis. Transporte mit losen Teilen oder Trägern, die nicht
 * ins bzw. aus dem Regal gehen, erledigt „Transport“ weiter von Hand.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { berlinToUtc } from '../terminplan.ts';
import { transportLabel } from '../transporte.ts';
import { audit } from './audit.ts';
import { notify } from './benachrichtigungen.ts';
import { scoped } from './db/index.ts';
import { carriers, catalogEntries, locations, transportLines, transports } from './db/schema.ts';
import { isUuid, type Who } from './lager.ts';

export type OrderKind = 'holen' | 'bringen';

const ACTIVE = ['confirmed', 'tentative'] as const;

function query(personId: string, areaId: string, lineId?: string) {
	return scoped(personId, (tx) => {
		const slot = alias(locations, 'slot');
		const outside = alias(catalogEntries, 'outside');
		const target = alias(catalogEntries, 'target');
		return tx
			.select({
				lineId: transportLines.id,
				transportId: transports.id,
				number: transports.number,
				status: transports.status,
				startsAt: transports.startsAt,
				endsAt: transports.endsAt,
				target: transports.target,
				targetPlaceId: transports.targetPlaceId,
				targetLabel: target.label,
				carrierId: carriers.id,
				code: carriers.code,
				slotId: carriers.slotId,
				slot: slot.label,
				outside: sql<string | null>`coalesce(${outside.label}, ${carriers.outsideNote})`,
				// in weiteren offenen Transporten (Hinweis, keine Sperre)
				also: sql<{ id: string; number: number; startsAt: string }[]>`(
					select coalesce(json_agg(json_build_object('id', t2.id, 'number', t2.number, 'startsAt', t2.starts_at) order by t2.starts_at), '[]'::json)
					from transport_line l2 join transport t2 on t2.id = l2.transport_id
					where l2.carrier_id = ${carriers.id} and t2.id <> ${transports.id}
						and t2.status in ('requested', 'confirmed', 'tentative', 'proposed'))`
			})
			.from(transportLines)
			.innerJoin(transports, eq(transports.id, transportLines.transportId))
			.innerJoin(carriers, eq(carriers.id, transportLines.carrierId))
			.leftJoin(slot, eq(slot.id, carriers.slotId))
			.leftJoin(outside, eq(outside.id, carriers.outsidePlaceId))
			.leftJoin(target, eq(target.id, transports.targetPlaceId))
			.where(
				and(
					eq(transportLines.areaId, areaId),
					isNotNull(transportLines.carrierId),
					isNull(transportLines.doneAt),
					inArray(transports.status, [...ACTIVE]),
					lineId ? eq(transportLines.id, lineId) : undefined
				)
			)
			.orderBy(asc(transports.startsAt), asc(carriers.code))
			.limit(300);
	});
}

type Row = Awaited<ReturnType<typeof query>>[number];

function kind(r: Row): OrderKind | null {
	if (r.target === 'store') return 'bringen';
	return r.slotId ? 'holen' : null;
}

function shape(r: Row) {
	const k = kind(r);
	if (!k) return null;
	return {
		...r,
		kind: k,
		// „WG-… aus Fach … → Ziel“ bzw. „WG-… von … → ins Lager“
		from: r.slotId ? `Fach ${r.slot}` : (r.outside ?? 'Ort offen'),
		/** Einlagern: Träger steht schon in einem Fach (Fach scannen schließt ab) */
		atTarget: k === 'bringen' && r.slotId !== null,
		to: k === 'holen' ? (r.targetLabel ?? '–') : 'ins Lager'
	};
}

/** Ende des heutigen Tages in Ortszeit (Mitternacht des nächsten Tages). */
function endOfTodayBerlin(now: Date): Date {
	const [y, mo, d] = now
		.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
		.split('-')
		.map(Number);
	const next = new Date(Date.UTC(y, mo - 1, d + 1));
	return berlinToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0, 0);
}

/**
 * Zähler für die Navigation: offene Aufträge heute und überfällig, wie
 * `listOrders().heute` (Einlagern immer, Holen nur aus einem Fach).
 */
export async function countTodayOrders(personId: string, areaId: string, now = new Date()) {
	const end = endOfTodayBerlin(now);
	const [r] = await scoped(personId, (tx) =>
		tx
			.select({ n: sql<number>`count(*)::int` })
			.from(transportLines)
			.innerJoin(transports, eq(transports.id, transportLines.transportId))
			.innerJoin(carriers, eq(carriers.id, transportLines.carrierId))
			.where(
				and(
					eq(transportLines.areaId, areaId),
					isNull(transportLines.doneAt),
					inArray(transports.status, [...ACTIVE]),
					lt(transports.startsAt, end),
					sql`(${transports.target} = 'store' or ${carriers.slotId} is not null)`
				)
			)
	);
	return r?.n ?? 0;
}

/** Offene Aufträge: heute und überfällig, die nächsten 7 Tage, später. */
export async function listOrders(personId: string, areaId: string, now = new Date()) {
	const rows = (await query(personId, areaId)).map(shape).filter((x) => x !== null);
	const endOfToday = endOfTodayBerlin(now);
	const inWeek = new Date(endOfToday.getTime() + 7 * 86_400_000);
	return {
		heute: rows.filter((r) => r.startsAt < endOfToday),
		woche: rows.filter((r) => r.startsAt >= endOfToday && r.startsAt < inWeek),
		spaeter: rows.filter((r) => r.startsAt >= inWeek)
	};
}

export async function getOrder(personId: string, areaId: string, lineId: string) {
	if (!isUuid(lineId)) return null;
	const [r] = await query(personId, areaId, lineId);
	return r ? shape(r) : null;
}

/**
 * Zeile erledigen (nachdem der Träger bewegt ist). Sind danach alle Zeilen des
 * Transports erledigt, wird er erledigt; Hinweis an die anfragende Person.
 */
export async function finishOrder(
	who: Who,
	area: { id: string; slug: string },
	lineId: string
): Promise<{ ok: true; transportDone: boolean } | { ok: false; message: string }> {
	if (!isUuid(lineId)) return { ok: false, message: 'Auftrag nicht gefunden.' };
	const r = await scoped(who.personId, async (tx) => {
		const [ref] = await tx
			.select({ transportId: transportLines.transportId })
			.from(transportLines)
			.where(and(eq(transportLines.id, lineId), eq(transportLines.areaId, area.id)));
		if (!ref) return 'Auftrag nicht gefunden.';
		// Erst den Transport, dann die Zeile sperren: parallele Abschlüsse warten
		const [t] = await tx
			.select({
				status: transports.status,
				number: transports.number,
				requestedBy: transports.requestedBy
			})
			.from(transports)
			.where(eq(transports.id, ref.transportId))
			.for('update');
		if (!t || !(ACTIVE as readonly string[]).includes(t.status))
			return 'Der Transport ist nicht mehr bestätigt.';
		const [line] = await tx
			.select({
				transportId: transportLines.transportId,
				doneAt: transportLines.doneAt,
				carrierId: transportLines.carrierId
			})
			.from(transportLines)
			.where(eq(transportLines.id, lineId))
			.for('update');
		if (!line || !line.carrierId) return 'Auftrag nicht gefunden.';
		if (line.doneAt) return 'Dieser Auftrag ist schon erledigt.';
		const done = await tx
			.update(transportLines)
			.set({ doneAt: sql`now()` })
			.where(and(eq(transportLines.id, lineId), isNull(transportLines.doneAt)))
			.returning({ id: transportLines.id });
		// RLS ohne Recht ändert still nichts: dann nicht weitermachen
		if (!done.length) return 'Kein Recht für diesen Auftrag.';
		const [{ open }] = await tx
			.select({ open: sql<number>`count(*)::int` })
			.from(transportLines)
			.where(and(eq(transportLines.transportId, line.transportId), isNull(transportLines.doneAt)));
		if (open > 0)
			return { done: false, id: line.transportId, number: t.number, requestedBy: t.requestedBy };
		// Alle Zeilen erledigt: Transport erledigt (Verlauf schreibt der Trigger)
		await tx
			.update(transports)
			.set({ status: 'done', updatedAt: new Date() })
			.where(eq(transports.id, line.transportId));
		return { done: true, id: line.transportId, number: t.number, requestedBy: t.requestedBy };
	});
	if (typeof r === 'string') return { ok: false, message: r };
	if (r.done) {
		await audit({
			category: 'admin',
			action: 'transport.done',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'transport',
			entityId: r.id,
			details: { number: r.number, stapler: true },
			ip: who.ip
		});
		if (r.requestedBy)
			await notify(
				[r.requestedBy],
				{
					areaId: area.id,
					kind: 'transport.done',
					label: `Neuigkeiten zu ${transportLabel(r.number)}`,
					link: `/bereich/${area.slug}/transporte/${r.id}`
				},
				who.personId
			);
	}
	return { ok: true, transportDone: r.done };
}

/** Steht der Träger schon am Ziel des Auftrags? (z. B. nach einem abgebrochenen Versuch) */
export function atGoal(
	o: NonNullable<Awaited<ReturnType<typeof getOrder>>>,
	after: { slotId: string | null; outsidePlaceId: string | null }
) {
	return o.kind === 'bringen'
		? after.slotId !== null
		: after.slotId === null && after.outsidePlaceId === o.targetPlaceId;
}

/** Aktueller Ort eines Trägers (für atGoal). */
export async function carrierPlace(personId: string, areaId: string, carrierId: string) {
	const [c] = await scoped(personId, (tx) =>
		tx
			.select({ slotId: carriers.slotId, outsidePlaceId: carriers.outsidePlaceId })
			.from(carriers)
			.where(and(eq(carriers.id, carrierId), eq(carriers.areaId, areaId)))
	);
	return c ?? null;
}
