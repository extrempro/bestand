/**
 * Änderungsscheine (Etappe 4d, Spec Kap. 6.8): für ein Teil mit Beschreibung,
 * Dringlichkeit und optional einem Foto mit Markierungen (Stift, Pfeil, Kreis,
 * Nummern) und einem Text je Nummer. Anlegen Bearbeiten und Bereichsverwaltung;
 * den Status setzen zusätzlich die Werkstatt. Die markierte Fassung zeichnet
 * der Worker aus den Markierungen (nicht das Gerät). Die Werkstatt bekommt einen
 * Hinweis in der App, die gewählten Empfänger (empfaenger.ts) eine Mail – beides
 * nur mit Link, ohne Inhalte.
 */
import { appName } from './marke.ts';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { MAX_UPLOAD_BYTES, sniffImage } from '../teile.ts';
import { der } from '../begriffe.ts';
import { parseTag } from '../projekte.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { notify, peopleWithRole } from './benachrichtigungen.ts';
import { scoped } from './db/index.ts';
import {
	files,
	items,
	REPAIR_STATUSES,
	REPAIR_URGENCIES,
	repairEvents,
	repairOrders,
	type RepairMark
} from './db/schema.ts';
import {
	chooseRecipients,
	MAX_CHOSEN,
	recipientNames,
	saveChosen,
	type Recipient
} from './empfaenger.ts';
import { isUuid, withNames, type Who } from './lager.ts';
import { queueMail } from './mail.ts';
import { AttemptLimiter } from './rate-limit.ts';
import { filesDir } from './teile.ts';

export type RepairStatus = (typeof REPAIR_STATUSES)[number];
export type RepairUrgency = (typeof REPAIR_URGENCIES)[number];
export const STATUS_LABELS: Record<RepairStatus, string> = {
	offen: 'offen',
	in_arbeit: 'in Arbeit',
	erledigt: 'erledigt'
};
export const URGENCY_LABELS: Record<RepairUrgency, string> = {
	normal: 'normal',
	eilig: 'eilig',
	sofort: 'sofort'
};
/** „Fertig bis“ höchstens so viele Tage im Voraus */
export const MAX_DUE_DAYS = 730;
export const MAX_MARKS = 200;
/** passend zur Grenze der Datenbank (64 KB Markierungen) */
export const MAX_POINTS = 2000;
const MAX_MARKS_BYTES = 60_000;
const MAX_NOTES_BYTES = 15_000;
export const MAX_NUMBER = 99;
export const MAX_NOTE = 300;

/** Anlegen je Person: höchstens 30 in 10 Minuten (Uploads, Mails) */
export const repairLimiter = new AttemptLimiter({ limit: 30, windowMs: 10 * 60_000 });
/** Mails durch neue Scheine je Person: höchstens 60 in 10 Minuten (der Worker sendet 20 je Minute) */
export const mailLimiter = new AttemptLimiter({ limit: 60, windowMs: 10 * 60_000 });
/** Statuswechsel je Person: höchstens 30 in 15 Minuten */
export const statusLimiter = new AttemptLimiter({ limit: 30, windowMs: 15 * 60_000 });
const uploading = new Set<string>();

/** Bezeichnung eines Scheins mit dem Begriff des Bereichs, z. B. „Änderungsschein 12“. */
export async function repairLabel(areaId: string, n: number) {
	return `${(await begriffeFuerBereich(areaId)).aenderung.ein} ${n}`;
}

function cleanText(v: string, max: number): string {
	return Array.from(
		v
			.normalize('NFKC')
			.replace(/\r\n?/g, '\n')
			.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\n' ? '\n' : ' '))
	)
		.slice(0, max)
		.join('')
		.replace(/[ \t]+/g, ' ')
		.trim();
}

const round = (x: number) => Math.round(x * 10_000) / 10_000;

/** Markierungen aus dem Formular (JSON) prüfen; null bei ungültigen Daten. */
export function parseMarks(raw: string): RepairMark[] | null {
	if (!raw.trim()) return [];
	if (raw.length > 200_000) return null;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!Array.isArray(data) || data.length > MAX_MARKS) return null;
	const out: RepairMark[] = [];
	let total = 0;
	const numbers = new Set<number>();
	for (const m of data as unknown[]) {
		if (!m || typeof m !== 'object') return null;
		const { kind, color, points, n } = m as Record<string, unknown>;
		if (kind !== 'stift' && kind !== 'pfeil' && kind !== 'kreis' && kind !== 'nummer') return null;
		if (color !== 'rot' && color !== 'gelb') return null;
		if (!Array.isArray(points)) return null;
		const need = kind === 'stift' ? [2, 500] : kind === 'nummer' ? [1, 1] : [2, 2];
		if (points.length < need[0] || points.length > need[1]) return null;
		const pts: [number, number][] = [];
		for (const p of points as unknown[]) {
			if (!Array.isArray(p) || p.length !== 2) return null;
			const [x, y] = p as unknown[];
			if (typeof x !== 'number' || typeof y !== 'number') return null;
			if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1)
				return null;
			pts.push([round(x), round(y)]);
		}
		total += pts.length;
		if (total > MAX_POINTS) return null;
		const mark: RepairMark = { kind, color, points: pts };
		if (kind === 'nummer') {
			if (
				typeof n !== 'number' ||
				!Number.isInteger(n) ||
				n < 1 ||
				n > MAX_NUMBER ||
				numbers.has(n)
			)
				return null;
			numbers.add(n);
			mark.n = n;
		} else if (n !== undefined) return null;
		out.push(mark);
	}
	return out;
}

/** Texte je Nummer aus dem Formular (Felder notiz-N); nur für vorhandene Nummern. */
export function parseNotes(form: FormData, marks: RepairMark[]): { n: number; text: string }[] {
	const out: { n: number; text: string }[] = [];
	for (const m of marks) {
		if (m.kind !== 'nummer' || !m.n) continue;
		const v = form.get(`notiz-${m.n}`);
		const text = typeof v === 'string' ? cleanText(v, MAX_NOTE) : '';
		if (text) out.push({ n: m.n, text });
	}
	return out.sort((a, b) => a.n - b.n);
}

export interface RepairInput {
	itemId: string;
	description: string;
	urgency: string;
	marks: string;
	photo: File | null;
	form: FormData;
	/** JJJJ-MM-TT oder leer */
	dueOn?: string;
	/** gewählte Empfänger; ohne Angabe die Vorauswahl des Bereichs */
	recipientIds?: string[];
}

type Errors = Record<string, string>;

/** Heute in Deutschland als JJJJ-MM-TT */
export const heute = (now = new Date()) =>
	now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

/** „Fertig bis“ prüfen: '' = ohne, sonst von heute bis MAX_DUE_DAYS im Voraus; null = ungültig. */
export function parseDue(raw: string, now = new Date()): string | null {
	const v = parseTag(raw);
	if (!v) return v;
	const max = heute(new Date(now.getTime() + MAX_DUE_DAYS * 86_400_000));
	return v >= heute(now) && v <= max ? v : null;
}

/** Änderungsschein anlegen (mit optionalem Foto). */
export async function createRepair(
	who: Who,
	area: { id: string; slug: string },
	input: RepairInput,
	origin: string | undefined
): Promise<{ ok: true; id: string; number: number } | { ok: false; errors: Errors }> {
	const errors: Errors = {};
	if (!isUuid(input.itemId))
		errors.teil = `${(await begriffeFuerBereich(area.id)).teil.ein} nicht gefunden.`;
	const description = cleanText(input.description, 2000);
	if (Array.from(description).length < 3)
		errors.beschreibung = 'Bitte beschreiben, was zu tun ist (mindestens 3 Zeichen).';
	const urgency = (REPAIR_URGENCIES as readonly string[]).includes(input.urgency)
		? (input.urgency as RepairUrgency)
		: null;
	if (!urgency) errors.dringlichkeit = 'Bitte die Dringlichkeit wählen.';
	const dueOn = parseDue(input.dueOn ?? '');
	if (dueOn === null) errors.fertigBis = 'Bitte ein Datum ab heute, höchstens zwei Jahre voraus.';
	const recipients = await chooseRecipients(who.personId, area.id, input.recipientIds);
	if (!recipients)
		errors.empfaenger = `Diese Auswahl ist nicht mehr möglich. Bitte neu wählen, höchstens ${MAX_CHOSEN}.`;
	const photo = input.photo && input.photo.size > 0 ? input.photo : null;
	let bytes: Uint8Array | null = null;
	let kind: 'jpeg' | 'png' | 'webp' | null = null;
	if (photo) {
		if (photo.size > MAX_UPLOAD_BYTES) errors.foto = 'Foto zu groß (höchstens 15 MB).';
		else {
			bytes = new Uint8Array(await photo.arrayBuffer());
			kind = sniffImage(bytes.subarray(0, 16));
			if (!kind) errors.foto = 'Nur Fotos als JPEG, PNG oder WebP (kein HEIC, kein SVG).';
		}
	}
	const marks = parseMarks(input.marks);
	if (marks === null || Buffer.byteLength(JSON.stringify(marks)) > MAX_MARKS_BYTES)
		errors.markierungen = 'Zu viele oder ungültige Markierungen. Bitte weniger zeichnen.';
	else if (marks.length && !photo) errors.markierungen = 'Markierungen gibt es nur mit Foto.';
	if (Object.keys(errors).length) return { ok: false, errors };
	const notes = parseNotes(input.form, marks!);
	if (Buffer.byteLength(JSON.stringify(notes)) > MAX_NOTES_BYTES)
		return { ok: false, errors: { markierungen: 'Die Texte je Nummer sind zusammen zu lang.' } };

	if (uploading.has(who.personId))
		return { ok: false, errors: { form: 'Es läuft schon ein Upload. Bitte kurz warten.' } };
	if (repairLimiter.acquire(who.personId) > 0)
		return {
			ok: false,
			errors: {
				form: `Zu viele ${(await begriffeFuerBereich(area.id)).aenderung.mehr} in kurzer Zeit. Bitte später noch einmal.`
			}
		};
	for (const x of recipients!)
		if (x.mail && mailLimiter.acquire(who.personId) > 0)
			return {
				ok: false,
				errors: {
					empfaenger: 'Zu viele Mails in kurzer Zeit. Bitte weniger Empfänger wählen oder später.'
				}
			};
	uploading.add(who.personId);
	const fileId = bytes ? randomUUID() : null;
	const incoming = join(filesDir(), 'incoming');
	const tmp = fileId ? join(incoming, `${fileId}.part`) : null;
	try {
		if (tmp && bytes) {
			await mkdir(incoming, { recursive: true, mode: 0o700 });
			await writeFile(tmp, bytes, { mode: 0o600, flag: 'wx' });
		}
		const r = await scoped(who.personId, async (tx) => {
			const [it] = await tx
				.select({ id: items.id })
				.from(items)
				.where(and(eq(items.id, input.itemId), eq(items.areaId, area.id)));
			if (!it) return null;
			if (fileId && bytes && kind)
				await tx
					.insert(files)
					.values({ id: fileId, areaId: area.id, mime: `image/${kind}`, size: bytes.byteLength });
			const [row] = await tx
				.insert(repairOrders)
				.values({
					areaId: area.id,
					number: 0, // vergibt der Trigger
					itemId: input.itemId,
					description,
					urgency: urgency!,
					photoFileId: fileId,
					marks: marks!,
					notes,
					dueOn: dueOn || null,
					createdBy: who.personId
				})
				.returning({ id: repairOrders.id, number: repairOrders.number });
			await saveChosen(tx, area.id, row.id, recipients!);
			return row;
		});
		if (!r) {
			if (tmp) await rm(tmp, { force: true });
			return {
				ok: false,
				errors: { teil: `${(await begriffeFuerBereich(area.id)).teil.ein} nicht gefunden.` }
			};
		}
		// erst nach dem Eintrag sichtbar für den Worker
		if (tmp && fileId) await rename(tmp, join(incoming, fileId));
		await audit({
			category: 'admin',
			action: 'repair.created',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'repair',
			entityId: r.id,
			details: {
				number: r.number,
				photo: !!fileId,
				marks: marks!.length,
				recipients: recipients!.length
			},
			ip: who.ip
		});
		await announce(area, r, who.personId, origin, recipients!);
		return { ok: true, id: r.id, number: r.number };
	} catch (e) {
		if (tmp) await rm(tmp, { force: true });
		// Grenzen der Datenbank (Größe, Länge): verständliche Meldung statt Fehlerseite
		const code =
			(e as { code?: string; cause?: { code?: string } }).cause?.code ??
			(e as { code?: string }).code;
		// Empfänger wurde gerade aus der Liste genommen
		if (code === '23503')
			return { ok: false, errors: { empfaenger: 'Bitte die Empfänger neu wählen.' } };
		if (code === '23514')
			return { ok: false, errors: { form: 'Die Angaben sind zu umfangreich. Bitte kürzen.' } };
		throw e;
	} finally {
		uploading.delete(who.personId);
	}
}

/** Hinweis an die Werkstatt und gewählte Personen (App), Mail an die Empfänger – nur mit Link. */
async function announce(
	area: { id: string; slug: string },
	r: { id: string; number: number },
	actorId: string,
	origin: string | undefined,
	recipients: Recipient[]
) {
	const link = `/bereich/${area.slug}/aenderungen/${r.id}`;
	const label = `Neuigkeiten zu ${await repairLabel(area.id, r.number)}`;
	const people = [
		...(await peopleWithRole(area.id, ['werkstatt'])),
		...recipients.flatMap((x) => (x.personId ? [x.personId] : []))
	];
	await notify(people, { areaId: area.id, kind: 'repair.created', label, link }, actorId);
	if (!recipients.length || !origin) return;
	await queueMail(
		recipients.map((x) => x.address),
		{
			kind: 'repair.created',
			subject: `${(await appName()).name}: ${label}`,
			body: `Es gibt ${label}.\n\n${origin}${link}\n\nDiese Mail wurde automatisch versendet.`
		}
	);
}

/** Offene Änderungsscheine (offen, in Arbeit) für den Zähler in der Navigation. */
export async function countOpenRepairs(personId: string, areaId: string): Promise<number> {
	const [r] = await scoped(personId, (tx) =>
		tx
			.select({ n: sql<number>`count(*)::int` })
			.from(repairOrders)
			.where(
				and(eq(repairOrders.areaId, areaId), inArray(repairOrders.status, ['offen', 'in_arbeit']))
			)
	);
	return r?.n ?? 0;
}

/** Liste je Bereich (offene zuerst) oder je Teil. */
/** Filter der Liste: unerledigt = offen und in Arbeit (Standard), dazu je Status und alle */
export const REPAIR_LIST_STATUS = ['unerledigt', 'offen', 'in_arbeit', 'erledigt', 'alle'] as const;
export type RepairListStatus = (typeof REPAIR_LIST_STATUS)[number];

export function repairStatusFromParam(v: string | null): RepairListStatus {
	return (REPAIR_LIST_STATUS as readonly string[]).includes(v ?? '')
		? (v as RepairListStatus)
		: 'unerledigt';
}

function repairStatusWhere(status: RepairListStatus | undefined) {
	switch (status) {
		case 'unerledigt':
			return inArray(repairOrders.status, ['offen', 'in_arbeit']);
		case 'offen':
			return eq(repairOrders.status, 'offen');
		case 'in_arbeit':
			return eq(repairOrders.status, 'in_arbeit');
		case 'erledigt':
			return eq(repairOrders.status, 'erledigt');
		default:
			return undefined;
	}
}

export async function listRepairs(
	personId: string,
	areaId: string,
	filter: { status?: RepairListStatus; itemId?: string; mine?: boolean } = {}
) {
	if (filter.itemId !== undefined && !isUuid(filter.itemId)) return [];
	return scoped(personId, (tx) =>
		tx
			.select({
				id: repairOrders.id,
				number: repairOrders.number,
				status: repairOrders.status,
				urgency: repairOrders.urgency,
				createdAt: repairOrders.createdAt,
				dueOn: repairOrders.dueOn,
				// Anfang der Beschreibung als Titel der Zeile
				summary: sql<string>`left(split_part(${repairOrders.description}, E'\n', 1), 80)`,
				mine: sql<boolean>`${repairOrders.createdBy} is not distinct from ${personId}::uuid`,
				itemId: items.id,
				itemCode: items.code,
				itemTitle: items.title,
				photo: sql<boolean>`${repairOrders.photoFileId} is not null`
			})
			.from(repairOrders)
			.innerJoin(items, eq(items.id, repairOrders.itemId))
			.where(
				and(
					eq(repairOrders.areaId, areaId),
					filter.itemId ? eq(repairOrders.itemId, filter.itemId) : undefined,
					repairStatusWhere(filter.status),
					filter.mine ? eq(repairOrders.createdBy, personId) : undefined
				)
			)
			.orderBy(
				sql`case ${repairOrders.status} when 'erledigt' then 1 else 0 end`,
				sql`case ${repairOrders.urgency} when 'sofort' then 0 when 'eilig' then 1 else 2 end`,
				sql`${repairOrders.dueOn} asc nulls last`,
				desc(repairOrders.number)
			)
			.limit(300)
	);
}

/** Zahlen je Status für die Chips (mit „nur meine“) */
export async function countRepairs(personId: string, areaId: string, mine = false) {
	return scoped(personId, async (tx) => {
		const [r] = await tx
			.select({
				offen: sql<number>`count(*) filter (where ${repairOrders.status} = 'offen')::int`,
				in_arbeit: sql<number>`count(*) filter (where ${repairOrders.status} = 'in_arbeit')::int`,
				erledigt: sql<number>`count(*) filter (where ${repairOrders.status} = 'erledigt')::int`,
				alle: sql<number>`count(*)::int`
			})
			.from(repairOrders)
			.where(
				and(
					eq(repairOrders.areaId, areaId),
					mine ? eq(repairOrders.createdBy, personId) : undefined
				)
			);
		return { ...r, unerledigt: r.offen + r.in_arbeit };
	});
}

export async function getRepair(personId: string, areaId: string, id: string) {
	if (!isUuid(id)) return null;
	const r = await scoped(personId, async (tx) => {
		const [o] = await tx
			.select({
				id: repairOrders.id,
				number: repairOrders.number,
				status: repairOrders.status,
				urgency: repairOrders.urgency,
				description: repairOrders.description,
				marks: repairOrders.marks,
				notes: repairOrders.notes,
				photoFileId: repairOrders.photoFileId,
				markedFileId: repairOrders.markedFileId,
				renderPending: repairOrders.renderPending,
				photoStatus: sql<
					string | null
				>`(select f.status from file f where f.id = ${repairOrders.photoFileId})`,
				createdAt: repairOrders.createdAt,
				dueOn: repairOrders.dueOn,
				itemId: items.id,
				itemCode: items.code,
				itemTitle: items.title
			})
			.from(repairOrders)
			.innerJoin(items, eq(items.id, repairOrders.itemId))
			.where(and(eq(repairOrders.id, id), eq(repairOrders.areaId, areaId)));
		if (!o) return null;
		const events = await tx
			.select({ status: repairEvents.status, personId: repairEvents.personId, at: repairEvents.at })
			.from(repairEvents)
			.where(eq(repairEvents.repairId, id))
			.orderBy(asc(repairEvents.at), asc(repairEvents.id));
		return { o, events };
	});
	if (!r) return null;
	return {
		...r.o,
		events: await withNames(r.events),
		recipients: await recipientNames(personId, areaId, id)
	};
}

/** Status setzen: Bearbeiten, Bereichsverwaltung, Werkstatt (RLS). */
export async function setRepairStatus(
	who: Who,
	area: { id: string; slug: string },
	id: string,
	status: string
) {
	if (!isUuid(id) || !(REPAIR_STATUSES as readonly string[]).includes(status))
		return { ok: false as const, message: 'Ungültige Eingabe.' };
	if (statusLimiter.acquire(who.personId) > 0)
		return { ok: false as const, message: 'Zu viele Änderungen. Bitte später noch einmal.' };
	// gleicher Status: nichts schreiben; den Zeitpunkt setzt der Trigger
	const r = await scoped(who.personId, (tx) =>
		tx
			.update(repairOrders)
			.set({ status: status as RepairStatus })
			.where(
				and(
					eq(repairOrders.id, id),
					eq(repairOrders.areaId, area.id),
					sql`${repairOrders.status} <> ${status}::repair_status`
				)
			)
			.returning({ number: repairOrders.number, createdBy: repairOrders.createdBy })
	);
	if (!r.length && (await getRepair(who.personId, area.id, id))?.status === status)
		return { ok: true as const };
	if (!r.length)
		return {
			ok: false as const,
			message: `Kein Recht für ${der((await begriffeFuerBereich(area.id)).aenderung, 'akk')}.`
		};
	await audit({
		category: 'admin',
		action: 'repair.status',
		actorId: who.personId,
		areaId: area.id,
		entityType: 'repair',
		entityId: id,
		details: { status },
		ip: who.ip
	});
	if (r[0].createdBy)
		await notify(
			[r[0].createdBy],
			{
				areaId: area.id,
				kind: 'repair.status',
				label: `Neuigkeiten zu ${await repairLabel(area.id, r[0].number)}`,
				link: `/bereich/${area.slug}/aenderungen/${id}`
			},
			who.personId
		);
	return { ok: true as const };
}
