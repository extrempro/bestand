/**
 * Transporte (Spec Kap. 6.4): anfragen, beantworten, annehmen, zurückziehen,
 * Liste und Woche. Alles über scoped() (RLS je Bereich); Übergänge prüft
 * zusätzlich der Trigger bestand_check_transport. Benachrichtigungen ohne
 * Inhalte und ohne Namen (Kap. 7) nach dem Speichern.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { searchKey, validLookup } from '../lager.ts';
import { berlinToUtc } from '../terminplan.ts';
import {
	acceptAllowed,
	answerAllowed,
	MAX_LINES,
	MAX_NOTE,
	OPEN_STATUSES,
	parseLocal,
	transportLabel,
	withdrawAllowed,
	type Answer,
	type TransportStatus
} from '../transporte.ts';
import { ein, neu } from '../begriffe.ts';
import type { GroupHint } from '../zusammenstellungen.ts';
import { audit } from './audit.ts';
import { groupsFor } from './zusammenstellungen.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { AttemptLimiter } from './rate-limit.ts';
import { notify, peopleWithRole } from './benachrichtigungen.ts';
import { scoped, type ScopedTx } from './db/index.ts';
import {
	carrierTypes,
	carriers,
	catalogEntries,
	items,
	locations,
	projects,
	transportEvents,
	transportLines,
	transports
} from './db/schema.ts';
import { isUuid, withNames, type Errors, type Result, type Who } from './lager.ts';

/** Anfragen und Antworten je Person: höchstens 30 in 15 Minuten (gegen Fluten). */
export const changeLimiter = new AttemptLimiter({ limit: 30, windowMs: 15 * 60_000 });

export interface TransportInput {
	/** Kennungen von Trägern und Teilen, wie getippt oder gescannt */
	codes: string[];
	target: string;
	placeId: string;
	date: string;
	time: string;
	/** Zeitraum: Ende (leer = fester Termin) */
	endDate: string;
	endTime: string;
	projectId: string;
	note: string;
}

const MAX_SPAN_DAYS = 31;

function cleanNote(v: string): string {
	return Array.from(v.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\n' ? '\n' : ' ')))
		.slice(0, MAX_NOTE)
		.join('')
		.trim();
}

/** Ergibt der Zeitpunkt in Ortszeit wieder dieselbe Uhrzeit? (nicht in der Lücke der Umstellung) */
function sameLocal(t: Date, h: number, mi: number): boolean {
	const p = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(t);
	return p === `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

/** Beginn des heutigen Tages in Ortszeit */
function startOfToday(now = new Date()): Date {
	const [y, mo, d] = now
		.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
		.split('-')
		.map(Number);
	return berlinToUtc(y, mo, d, 0, 0, 0);
}

/** Termin bzw. Zeitraum aus Ortszeit; Fehler unter `prefix`. */
export function parseWhen(
	date: string,
	time: string,
	endDate: string,
	endTime: string,
	errors: Errors,
	prefix = ''
): { start: Date; end: Date | null } | null {
	const s = parseLocal(date.trim(), time.trim());
	if (!s) {
		errors[`${prefix}datum`] = 'Bitte Datum und Uhrzeit angeben.';
		return null;
	}
	const start = berlinToUtc(s.y, s.mo, s.d, s.h, s.mi, 0);
	if (!sameLocal(start, s.h, s.mi)) {
		errors[`${prefix}datum`] = 'Diese Uhrzeit gibt es am Tag der Zeitumstellung nicht.';
		return null;
	}
	if (start < startOfToday()) {
		errors[`${prefix}datum`] = 'Der Termin liegt in der Vergangenheit.';
		return null;
	}
	let end: Date | null = null;
	if (endDate.trim() || endTime.trim()) {
		const e = parseLocal((endDate.trim() || date).trim(), endTime.trim());
		if (!e) {
			errors[`${prefix}bis`] = 'Bitte das Ende des Zeitraums mit Uhrzeit angeben.';
			return null;
		}
		end = berlinToUtc(e.y, e.mo, e.d, e.h, e.mi, 0);
		if (!sameLocal(end, e.h, e.mi)) {
			errors[`${prefix}bis`] = 'Diese Uhrzeit gibt es am Tag der Zeitumstellung nicht.';
			return null;
		}
		if (end <= start) {
			errors[`${prefix}bis`] = 'Das Ende liegt vor dem Anfang.';
			return null;
		}
		if (end.getTime() - start.getTime() > MAX_SPAN_DAYS * 86_400_000) {
			errors[`${prefix}bis`] = `Ein Zeitraum ist höchstens ${MAX_SPAN_DAYS} Tage lang.`;
			return null;
		}
	}
	return { start, end };
}

/** Kennungen auflösen: Träger oder Teil im Bereich, mit Herkunft als Text. */
async function resolveCodes(tx: ScopedTx, areaId: string, codes: string[], errors: Errors) {
	const lines: {
		carrierId: string | null;
		itemId: string | null;
		fromLabel: string;
		code: string;
	}[] = [];
	const unknown: string[] = [];
	const seen = new Set<string>();
	const carrierSlot = alias(locations, 'carrier_slot');
	const itemSlot = alias(locations, 'item_slot');
	const place = alias(catalogEntries, 'place');
	const itemCarrier = alias(carriers, 'item_carrier');
	for (const raw of codes) {
		if (!validLookup(raw)) {
			unknown.push(raw.slice(0, 20));
			continue;
		}
		const key = searchKey(raw);
		if (seen.has(key)) continue;
		seen.add(key);
		const [c] = await tx
			.select({
				id: carriers.id,
				code: carriers.code,
				active: carriers.active,
				slot: carrierSlot.label,
				outside: sql<string | null>`coalesce(${place.label}, ${carriers.outsideNote})`
			})
			.from(carriers)
			.leftJoin(carrierSlot, eq(carrierSlot.id, carriers.slotId))
			.leftJoin(place, eq(place.id, carriers.outsidePlaceId))
			.where(and(eq(carriers.areaId, areaId), eq(carriers.searchKey, key)));
		if (c) {
			if (!c.active) errors.kennungen = `${c.code} ist ausgemustert.`;
			lines.push({
				carrierId: c.id,
				itemId: null,
				code: c.code,
				fromLabel: c.slot ? `Fach ${c.slot}` : (c.outside ?? 'Ort offen')
			});
			continue;
		}
		const [i] = await tx
			.select({
				id: items.id,
				code: items.code,
				status: items.status,
				carrier: itemCarrier.code,
				slot: itemSlot.label
			})
			.from(items)
			.leftJoin(itemCarrier, eq(itemCarrier.id, items.carrierId))
			.leftJoin(itemSlot, eq(itemSlot.id, items.slotId))
			.where(and(eq(items.areaId, areaId), eq(items.searchKey, key)));
		if (i) {
			if (i.status === 'retired') errors.kennungen = `${i.code} ist ausgesondert.`;
			lines.push({
				carrierId: null,
				itemId: i.id,
				code: i.code,
				fromLabel: i.carrier ? `auf ${i.carrier}` : i.slot ? `Fach ${i.slot}` : 'ohne Ort'
			});
			continue;
		}
		unknown.push(raw.slice(0, 20));
	}
	if (unknown.length)
		errors.kennungen = `Nicht gefunden: ${unknown.slice(0, 5).join(', ')}${unknown.length > 5 ? ' …' : ''}`;
	if (!lines.length && !errors.kennungen) {
		const B = await begriffeFuerBereich(areaId);
		errors.kennungen = `Bitte mindestens ${ein(B.traeger, 'akk')} oder ${ein(B.teil, 'akk')} angeben.`;
	}
	if (lines.length > MAX_LINES) errors.kennungen = await zuViele(areaId);
	return lines;
}

const zuViele = async (areaId: string) => {
	const B = await begriffeFuerBereich(areaId);
	return `Höchstens ${MAX_LINES} ${B.traeger.mehr} bzw. ${B.teil.mehr} je Transport.`;
};

function auditChange(who: Who, areaId: string, id: string, what: string, number: number) {
	return audit({
		category: 'admin',
		action: `transport.${what}`,
		actorId: who.personId,
		areaId,
		entityType: 'transport',
		entityId: id,
		details: { number },
		ip: who.ip
	});
}

/** Personen-ID entfernen, wenn Namen nicht gezeigt werden. */
function omitPerson<T extends { personId: string | null }>(r: T): Omit<T, 'personId'> {
	const copy: Partial<T> = { ...r };
	delete copy.personId;
	return copy as Omit<T, 'personId'>;
}

function link(slug: string, id: string): string {
	return `/bereich/${slug}/transporte/${id}`;
}

/** Transport anfragen (Bearbeiten, Bereichsverwaltung). */
export async function createTransport(
	who: Who,
	area: { id: string; slug: string },
	input: TransportInput
): Promise<Result<{ id: string; number: number }>> {
	const errors: Errors = {};
	if (input.codes.length > MAX_LINES * 2) {
		return { ok: false, errors: { kennungen: await zuViele(area.id) } };
	}
	const target = input.target === 'store' ? 'store' : input.target === 'place' ? 'place' : null;
	if (!target) errors.ziel = 'Bitte ein Ziel wählen.';
	if (target === 'place' && !isUuid(input.placeId)) errors.ziel = 'Bitte einen Ort wählen.';
	if (input.projectId && !isUuid(input.projectId))
		errors.projekt = neu((await begriffeFuerBereich(area.id)).projekt, 'Unbekannt') + '.';
	const when = parseWhen(input.date, input.time, input.endDate, input.endTime, errors);
	const note = cleanNote(input.note);

	const r = await scoped(who.personId, async (tx) => {
		if (target === 'place' && isUuid(input.placeId)) {
			const [p] = await tx
				.select({ id: catalogEntries.id })
				.from(catalogEntries)
				.where(
					and(
						eq(catalogEntries.id, input.placeId),
						eq(catalogEntries.areaId, area.id),
						eq(catalogEntries.catalog, 'place'),
						eq(catalogEntries.active, true)
					)
				);
			if (!p) errors.ziel = 'Unbekannter Ort.';
		}
		if (input.projectId && isUuid(input.projectId)) {
			const [p] = await tx
				.select({ id: projects.id })
				.from(projects)
				.where(
					and(
						eq(projects.id, input.projectId),
						isNull(projects.mergedIntoId),
						eq(projects.ended, false)
					)
				);
			if (!p) errors.projekt = neu((await begriffeFuerBereich(area.id)).projekt, 'Unbekannt') + '.';
		}
		const lines = await resolveCodes(tx, area.id, input.codes, errors);
		if (Object.keys(errors).length || !when || !target) return null;

		// Nummer (fortlaufend je Bereich) und Zeitstempel setzt der Trigger
		// bestand_number_transport; den Verlauf schreibt bestand_transport_event.
		const [t] = await tx
			.insert(transports)
			.values({
				areaId: area.id,
				number: 0,
				target,
				targetPlaceId: target === 'place' ? input.placeId : null,
				startsAt: when.start,
				endsAt: when.end,
				projectId: input.projectId || null,
				note: note || null,
				requestedBy: who.personId
			})
			.returning({ id: transports.id, number: transports.number });
		await tx.insert(transportLines).values(
			lines.map((l) => ({
				areaId: area.id,
				transportId: t.id,
				carrierId: l.carrierId,
				itemId: l.itemId,
				fromLabel: l.fromLabel
			}))
		);
		return t;
	});
	if (!r) return { ok: false, errors };
	await notify(
		await peopleWithRole(area.id, ['transport']),
		{
			areaId: area.id,
			kind: 'transport.requested',
			label: `Neue Anfrage: ${transportLabel(r.number)}`,
			link: link(area.slug, r.id)
		},
		who.personId
	);
	return { ok: true, id: r.id, number: r.number };
}

/** Filter der Liste: offen (Standard), wartet (angefragt oder Vorschlag offen), bestätigt, erledigt (abgeschlossen), alle */
export const LIST_STATUS = ['offen', 'wartet', 'bestaetigt', 'erledigt', 'alle'] as const;
export type ListStatus = (typeof LIST_STATUS)[number];
const STATUS_GRUPPE: Record<Exclude<ListStatus, 'alle'>, TransportStatus[]> = {
	offen: OPEN_STATUSES,
	wartet: ['requested', 'proposed'],
	bestaetigt: ['confirmed', 'tentative'],
	erledigt: ['done', 'withdrawn']
};

export interface ListFilter {
	status?: ListStatus;
	mine?: boolean;
	/** Zeitfenster für die Woche */
	from?: Date;
	to?: Date;
}

/**
 * Transporte eines Bereichs. Namen der anfragenden Person nur für Rollen, die
 * mit Transporten arbeiten (`names`).
 */
export async function listTransports(
	personId: string,
	areaId: string,
	f: ListFilter,
	names: boolean
) {
	const rows = await scoped(personId, (tx) => {
		const place = alias(catalogEntries, 'place');
		return tx
			.select({
				id: transports.id,
				number: transports.number,
				status: transports.status,
				target: transports.target,
				place: place.label,
				startsAt: transports.startsAt,
				endsAt: transports.endsAt,
				proposedStartsAt: transports.proposedStartsAt,
				personId: transports.requestedBy,
				mine: sql<boolean>`${transports.requestedBy} = ${personId}`,
				codes: sql<string>`(select string_agg(coalesce(c.code, i.code), ', ' order by coalesce(c.code, i.code)) from transport_line l left join carrier c on c.id = l.carrier_id left join item i on i.id = l.item_id where l.transport_id = ${transports.id})`,
				lines: sql<number>`(select count(*)::int from transport_line l where l.transport_id = ${transports.id})`,
				// die ersten drei Posten als Kennung mit Ziel und die erste Herkunft
				erste: sql<
					{ code: string; carrierId: string | null; itemId: string | null }[]
				>`(select coalesce(json_agg(json_build_object('code', x.code, 'carrierId', x.carrier_id, 'itemId', x.item_id) order by x.code), '[]'::json) from (select coalesce(c.code, i.code) as code, l.carrier_id, l.item_id from transport_line l left join carrier c on c.id = l.carrier_id left join item i on i.id = l.item_id where l.transport_id = ${transports.id} order by 1 limit 3) x)`,
				von: sql<
					string | null
				>`(select min(l.from_label) from transport_line l where l.transport_id = ${transports.id})`,
				vonVerschieden: sql<number>`(select count(distinct l.from_label)::int from transport_line l where l.transport_id = ${transports.id})`
			})
			.from(transports)
			.leftJoin(place, eq(place.id, transports.targetPlaceId))
			.where(
				and(
					eq(transports.areaId, areaId),
					f.status === 'alle'
						? undefined
						: inArray(transports.status, STATUS_GRUPPE[f.status ?? 'offen']),
					f.mine ? eq(transports.requestedBy, personId) : undefined,
					// Woche: Termin, Zeitraum oder Vorschlag berührt das Fenster
					f.from && f.to
						? or(
								and(
									lt(transports.startsAt, f.to),
									sql`coalesce(${transports.endsAt}, ${transports.startsAt}) >= ${f.from.toISOString()}::timestamptz`
								),
								and(
									eq(transports.status, 'proposed'),
									lt(transports.proposedStartsAt, f.to),
									gte(transports.proposedStartsAt, f.from)
								)
							)
						: undefined
				)
			)
			.orderBy(f.status === 'erledigt' ? desc(transports.startsAt) : asc(transports.startsAt))
			.limit(300);
	});
	const named = names ? await withNames(rows) : rows.map((r) => ({ ...omitPerson(r), person: '' }));
	return named;
}

export async function getTransport(personId: string, areaId: string, id: string, names: boolean) {
	if (!isUuid(id)) return null;
	const data = await scoped(personId, async (tx) => {
		const place = alias(catalogEntries, 'place');
		const [t] = await tx
			.select({
				id: transports.id,
				number: transports.number,
				status: transports.status,
				target: transports.target,
				place: place.label,
				startsAt: transports.startsAt,
				endsAt: transports.endsAt,
				proposedStartsAt: transports.proposedStartsAt,
				proposedEndsAt: transports.proposedEndsAt,
				note: transports.note,
				answerNote: transports.answerNote,
				projectId: transports.projectId,
				project: projects.title,
				requestedBy: transports.requestedBy,
				createdAt: transports.createdAt
			})
			.from(transports)
			.leftJoin(place, eq(place.id, transports.targetPlaceId))
			.leftJoin(projects, eq(projects.id, transports.projectId))
			.where(and(eq(transports.id, id), eq(transports.areaId, areaId)));
		if (!t) return null;
		const carrierSlot = alias(locations, 'carrier_slot');
		const itemSlot = alias(locations, 'item_slot');
		const itemCarrier = alias(carriers, 'item_carrier');
		const lines = await tx
			.select({
				id: transportLines.id,
				carrierId: transportLines.carrierId,
				itemId: transportLines.itemId,
				code: sql<string>`coalesce(${carriers.code}, ${items.code})`,
				title: items.title,
				fromLabel: transportLines.fromLabel,
				// aktueller Ort
				now: sql<string>`case
					when ${carriers.id} is not null then coalesce('Fach ' || ${carrierSlot.label}, 'außerhalb')
					when ${itemCarrier.code} is not null then 'auf ' || ${itemCarrier.code}
					when ${itemSlot.label} is not null then 'Fach ' || ${itemSlot.label}
					else 'ohne Ort' end`,
				doneAt: transportLines.doneAt,
				// Hinweis: derselbe Träger bzw. dasselbe Teil in weiteren offenen Transporten
				also: sql<{ id: string; number: number; startsAt: string }[]>`(
					select coalesce(json_agg(json_build_object('id', t2.id, 'number', t2.number, 'startsAt', t2.starts_at) order by t2.starts_at), '[]'::json)
					from transport_line l2 join transport t2 on t2.id = l2.transport_id
					where t2.id <> ${transportLines.transportId}
						and t2.status in ('requested', 'confirmed', 'tentative', 'proposed')
						and (l2.carrier_id = ${transportLines.carrierId} or l2.item_id = ${transportLines.itemId}))`
			})
			.from(transportLines)
			.leftJoin(carriers, eq(carriers.id, transportLines.carrierId))
			.leftJoin(carrierSlot, eq(carrierSlot.id, carriers.slotId))
			.leftJoin(items, eq(items.id, transportLines.itemId))
			.leftJoin(itemCarrier, eq(itemCarrier.id, items.carrierId))
			.leftJoin(itemSlot, eq(itemSlot.id, items.slotId))
			.where(eq(transportLines.transportId, t.id))
			.orderBy(asc(sql`coalesce(${carriers.code}, ${items.code})`));
		const events = await tx
			.select({
				kind: transportEvents.kind,
				status: transportEvents.status,
				details: transportEvents.details,
				personId: transportEvents.personId,
				at: transportEvents.at
			})
			.from(transportEvents)
			.where(eq(transportEvents.transportId, t.id))
			.orderBy(asc(transportEvents.at), asc(transportEvents.id));
		return { t, lines, events };
	});
	if (!data) return null;
	const { requestedBy, ...t } = data.t;
	const requester = names ? (await withNames([{ personId: requestedBy }]))[0].person : '';
	const events = names
		? await withNames(data.events)
		: data.events.map((e) => ({ ...omitPerson(e), person: '' }));
	return { ...t, requester, mine: requestedBy === personId, lines: data.lines, events };
}

type Change = {
	status: TransportStatus;
	set: Partial<typeof transports.$inferInsert>;
	kind: string;
	details?: Record<string, unknown>;
};

/** Eine Änderung speichern: Zeile sperren, Übergang prüfen, Verlauf schreiben. */
async function change(
	who: Who,
	area: { id: string; slug: string },
	id: string,
	decide: (t: {
		status: TransportStatus;
		requestedBy: string | null;
		proposedStartsAt: Date | null;
		proposedEndsAt: Date | null;
	}) => Change | string
): Promise<Result<{ number: number; requestedBy: string | null; kind: string }>> {
	if (!isUuid(id)) return { ok: false, errors: { form: 'Transport nicht gefunden.' } };
	const r = await scoped(who.personId, async (tx) => {
		const [t] = await tx
			.select({
				status: transports.status,
				number: transports.number,
				requestedBy: transports.requestedBy,
				proposedStartsAt: transports.proposedStartsAt,
				proposedEndsAt: transports.proposedEndsAt
			})
			.from(transports)
			.where(and(eq(transports.id, id), eq(transports.areaId, area.id)))
			.for('update');
		if (!t) return 'Transport nicht gefunden.';
		const c = decide(t);
		if (typeof c === 'string') return c;
		await tx
			.update(transports)
			.set({ ...c.set, status: c.status, updatedAt: new Date() })
			.where(and(eq(transports.id, id), eq(transports.areaId, area.id)));
		return { number: t.number, requestedBy: t.requestedBy, kind: c.kind };
	});
	if (typeof r === 'string') return { ok: false, errors: { form: r } };
	return { ok: true, ...r };
}

export interface AnswerInput {
	answer: Answer;
	note: string;
	date: string;
	time: string;
	endDate: string;
	endTime: string;
}

/** Antwort der Rolle „Transport“ (Rechte prüft der Aufrufer, zusätzlich der Trigger). */
export async function answerTransport(
	who: Who,
	area: { id: string; slug: string },
	id: string,
	input: AnswerInput
): Promise<Result> {
	const errors: Errors = {};
	const note = cleanNote(input.note);
	let proposal: { start: Date; end: Date | null } | null = null;
	if (input.answer === 'propose') {
		proposal = parseWhen(input.date, input.time, input.endDate, input.endTime, errors);
		if (!proposal) return { ok: false, errors };
	}
	const status: Record<Answer, TransportStatus> = {
		confirm: 'confirmed',
		tentative: 'tentative',
		propose: 'proposed',
		done: 'done'
	};
	const r = await change(who, area, id, (t) => {
		if (!answerAllowed(t.status, input.answer)) return 'Diese Antwort ist jetzt nicht möglich.';
		return {
			status: status[input.answer],
			kind: input.answer,
			set: {
				answerNote: note || null,
				proposedStartsAt: proposal ? proposal.start : null,
				proposedEndsAt: proposal ? proposal.end : null
			},
			details: proposal
				? { start: proposal.start.toISOString(), end: proposal.end?.toISOString() ?? null }
				: undefined
		};
	});
	if (!r.ok) return r;
	await auditChange(who, area.id, id, input.answer, r.number);
	if (r.requestedBy)
		await notify(
			[r.requestedBy],
			{
				areaId: area.id,
				kind: `transport.${input.answer}`,
				label: `Neuigkeiten zu ${transportLabel(r.number)}`,
				link: link(area.slug, id)
			},
			who.personId
		);
	return { ok: true };
}

/** Anfragende Person nimmt den vorgeschlagenen Termin an. */
export async function acceptProposal(
	who: Who,
	area: { id: string; slug: string },
	id: string
): Promise<Result> {
	const r = await change(who, area, id, (t) => {
		if (t.requestedBy !== who.personId)
			return 'Nur die anfragende Person nimmt einen Vorschlag an.';
		if (!acceptAllowed(t.status) || !t.proposedStartsAt)
			return 'Es gibt keinen Vorschlag zum Annehmen.';
		return {
			status: 'confirmed',
			kind: 'accepted',
			set: {
				startsAt: t.proposedStartsAt,
				endsAt: t.proposedEndsAt,
				proposedStartsAt: null,
				proposedEndsAt: null
			}
		};
	});
	if (!r.ok) return r;
	await auditChange(who, area.id, id, 'accepted', r.number);
	await notify(
		await peopleWithRole(area.id, ['transport']),
		{
			areaId: area.id,
			kind: 'transport.accepted',
			label: `Neuigkeiten zu ${transportLabel(r.number)}`,
			link: link(area.slug, id)
		},
		who.personId
	);
	return { ok: true };
}

/** Anfragende Person (oder Bereichsverwaltung, `areaAdmin`) zieht zurück. */
export async function withdrawTransport(
	who: Who,
	area: { id: string; slug: string },
	id: string,
	areaAdmin: boolean
): Promise<Result> {
	const r = await change(who, area, id, (t) => {
		if (t.requestedBy !== who.personId && !areaAdmin)
			return 'Nur die anfragende Person zieht zurück.';
		if (!withdrawAllowed(t.status)) return 'Dieser Transport ist schon abgeschlossen.';
		return { status: 'withdrawn', kind: 'withdrawn', set: {} };
	});
	if (!r.ok) return r;
	await auditChange(who, area.id, id, 'withdrawn', r.number);
	await notify(
		await peopleWithRole(area.id, ['transport']),
		{
			areaId: area.id,
			kind: 'transport.withdrawn',
			label: `Neuigkeiten zu ${transportLabel(r.number)}`,
			link: link(area.slug, id)
		},
		who.personId
	);
	return { ok: true };
}

/** Zahl der Transporte je Filter der Liste (für die Filterknöpfe). */
export async function countTransports(personId: string, areaId: string, mine: boolean) {
	const rows = await scoped(personId, (tx) =>
		tx
			.select({ status: transports.status, n: sql<number>`count(*)::int` })
			.from(transports)
			.where(
				and(eq(transports.areaId, areaId), mine ? eq(transports.requestedBy, personId) : undefined)
			)
			.groupBy(transports.status)
	);
	const n = (g: TransportStatus[]) =>
		rows.filter((r) => g.includes(r.status as TransportStatus)).reduce((a, r) => a + r.n, 0);
	return {
		offen: n(STATUS_GRUPPE.offen),
		wartet: n(STATUS_GRUPPE.wartet),
		bestaetigt: n(STATUS_GRUPPE.bestaetigt),
		erledigt: n(STATUS_GRUPPE.erledigt)
	};
}

/**
 * „Wartet auf dich“: neue Anfragen für die Rolle „Transport“ (`antworten`) und
 * Vorschläge zu eigenen Anfragen. Höchstens sechs, älteste Termine zuerst.
 */
export async function waitingForMe(personId: string, areaId: string, antworten: boolean) {
	return scoped(personId, (tx) => {
		const place = alias(catalogEntries, 'place');
		return tx
			.select({
				id: transports.id,
				number: transports.number,
				status: transports.status,
				target: transports.target,
				place: place.label,
				startsAt: transports.startsAt,
				proposedStartsAt: transports.proposedStartsAt,
				lines: sql<number>`(select count(*)::int from transport_line l where l.transport_id = ${transports.id})`
			})
			.from(transports)
			.leftJoin(place, eq(place.id, transports.targetPlaceId))
			.where(
				and(
					eq(transports.areaId, areaId),
					or(
						antworten ? eq(transports.status, 'requested') : undefined,
						and(eq(transports.status, 'proposed'), eq(transports.requestedBy, personId))
					)
				)
			)
			.orderBy(asc(transports.startsAt))
			.limit(6);
	});
}

export interface Kennung {
	code: string;
	art: 'traeger' | 'teil';
	titel: string;
	/** Ort jetzt */
	wo: string;
	/** ausgemustert bzw. ausgesondert */
	problem: string | null;
	/** weitere offene Transporte mit diesem Posten */
	auch: { number: number; startsAt: string }[];
	/** Zusammenstellungen des Teils bzw. der Ladung, für den Hinweis auf Fehlendes (seit 0.71.0) */
	gruppen: GroupHint[];
}

/** Eine Kennung für die Anfrage prüfen (Träger oder Teil im Bereich); null, wenn unbekannt. */
export async function lookupCode(
	personId: string,
	areaId: string,
	raw: string
): Promise<Kennung | null> {
	if (!validLookup(raw)) return null;
	const key = searchKey(raw);
	return scoped(personId, async (tx) => {
		const slot = alias(locations, 'slot');
		const place = alias(catalogEntries, 'place');
		const auch = (spalte: 'carrier_id' | 'item_id', id: string) =>
			tx.execute(
				sql`select t.number, to_char(t.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "startsAt" from transport_line l join transport t on t.id = l.transport_id
					where t.area_id = ${areaId} and t.status in ('requested', 'confirmed', 'tentative', 'proposed')
					and ${sql.raw(spalte === 'carrier_id' ? 'l.carrier_id' : 'l.item_id')} = ${id}
					order by t.starts_at limit 3`
			) as unknown as Promise<{ number: number; startsAt: string }[]>;
		const [c] = await tx
			.select({
				id: carriers.id,
				code: carriers.code,
				active: carriers.active,
				typ: carrierTypes.name,
				slot: slot.label,
				outside: sql<string | null>`coalesce(${place.label}, ${carriers.outsideNote})`,
				teile: sql<number>`(select count(*)::int from item i where i.carrier_id = ${carriers.id} and i.status <> 'retired')`
			})
			.from(carriers)
			.leftJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.leftJoin(slot, eq(slot.id, carriers.slotId))
			.leftJoin(place, eq(place.id, carriers.outsidePlaceId))
			.where(and(eq(carriers.areaId, areaId), eq(carriers.searchKey, key)));
		if (c) {
			return {
				code: c.code,
				art: 'traeger',
				titel: `${c.typ ?? ''}${c.typ ? ' · ' : ''}${c.teile} ${c.teile === 1 ? 'Teil' : 'Teile'}`,
				wo: c.slot ? `Fach ${c.slot}` : (c.outside ?? 'Ort offen'),
				problem: c.active ? null : 'ausgemustert',
				auch: [...(await auch('carrier_id', c.id))],
				gruppen: await groupsFor(tx, areaId, { carrierId: c.id })
			};
		}
		const itemCarrier = alias(carriers, 'item_carrier');
		const [i] = await tx
			.select({
				id: items.id,
				code: items.code,
				title: items.title,
				status: items.status,
				carrier: itemCarrier.code,
				slot: slot.label
			})
			.from(items)
			.leftJoin(itemCarrier, eq(itemCarrier.id, items.carrierId))
			.leftJoin(slot, eq(slot.id, items.slotId))
			.where(and(eq(items.areaId, areaId), eq(items.searchKey, key)));
		if (!i) return null;
		return {
			code: i.code,
			art: 'teil',
			titel: i.title,
			wo: i.carrier ? `auf ${i.carrier}` : i.slot ? `Fach ${i.slot}` : 'ohne Ort',
			problem: i.status === 'retired' ? 'ausgesondert' : null,
			auch: [...(await auch('item_id', i.id))],
			gruppen: await groupsFor(tx, areaId, { itemId: i.id })
		};
	});
}

/** Auswahl für das Formular: Orte außerhalb und offene Projekte. */
export async function transportFormContext(personId: string, areaId: string) {
	return scoped(personId, async (tx) => {
		const places = await tx
			.select({ id: catalogEntries.id, label: catalogEntries.label })
			.from(catalogEntries)
			.where(
				and(
					eq(catalogEntries.areaId, areaId),
					eq(catalogEntries.catalog, 'place'),
					eq(catalogEntries.active, true)
				)
			)
			.orderBy(asc(catalogEntries.sort), asc(catalogEntries.label));
		const open = await tx
			.select({ id: projects.id, title: projects.title })
			.from(projects)
			.where(and(isNull(projects.mergedIntoId), eq(projects.ended, false)))
			.orderBy(asc(projects.title))
			.limit(300);
		// zuletzt von dieser Person gewählte Orte (höchstens drei, nur aktive)
		const zuletzt = (await tx.execute(
			sql`select p.id from transport t join catalog_entry p on p.id = t.target_place_id
				where t.area_id = ${areaId} and t.requested_by = ${personId} and p.active
				group by p.id order by max(t.created_at) desc limit 3`
		)) as unknown as { id: string }[];
		return { places, projects: open, zuletzt: zuletzt.map((z) => z.id) };
	});
}
