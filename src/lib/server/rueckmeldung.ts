/**
 * Rückmeldungen (Fehler, Idee) an die System-Admins, mit Name der Person.
 * Nur über die Besitzer-Verbindung; die App-Rolle hat keinen Zugriff.
 * Erledigte Rückmeldungen werden nach KEEP_DONE_DAYS gelöscht (docs/datenschutz.md).
 */
import { and, desc, eq, isNotNull, lt, sql } from 'drizzle-orm';
import { audit } from './audit.ts';
import { notify } from './benachrichtigungen.ts';
import { db } from './db/index.ts';
import { feedback, persons } from './db/schema.ts';

export const KINDS = ['fehler', 'idee'] as const;
export type Kind = (typeof KINDS)[number];
export const TEXT_MIN = 3;
export const TEXT_MAX = 2000;
export const KEEP_DONE_DAYS = 90;
export const LIST_LIMIT = 200;
export const LINK = '/verwaltung/rueckmeldungen';

const PAGE = /^\/[A-Za-z0-9/_.-]{0,200}$/;
/** Steuerzeichen außer Tab, Zeilenumbruch und Wagenrücklauf */
// eslint-disable-next-line no-control-regex -- genau diese Zeichen sind gemeint
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Rücksprungseite: nur ein Pfad der eigenen App, sonst keine. */
export function cleanPage(raw: string | null | undefined): string | null {
	const v = (raw ?? '').trim();
	if (!PAGE.test(v) || v.includes('//') || v.includes('/.')) return null;
	return v;
}

export type Input = { kind: string; text: string; page: string | null };
export type Errors = Partial<Record<'kind' | 'text', string>>;

export function validate(input: Input): Errors {
	const errors: Errors = {};
	if (!KINDS.includes(input.kind as Kind)) errors.kind = 'Bitte wählen: Fehler oder Idee.';
	// Länge in Zeichen (Codepoints), wie die Datenbank zählt
	const len = [...input.text.trim()].length;
	if (CONTROL.test(input.text)) errors.text = 'Der Text enthält unzulässige Zeichen.';
	else if (len < TEXT_MIN) errors.text = 'Bitte beschreibe kurz, worum es geht.';
	else if (len > TEXT_MAX) errors.text = `Höchstens ${TEXT_MAX} Zeichen.`;
	return errors;
}

/** Legt eine Rückmeldung an und gibt allen aktiven System-Admins einen Hinweis (ohne Inhalt). */
export async function createFeedback(
	input: Input,
	personId: string,
	appVersion: string
): Promise<{ ok: true } | { ok: false; errors: Errors }> {
	const errors = validate(input);
	if (Object.keys(errors).length) return { ok: false, errors };
	await db.insert(feedback).values({
		personId,
		kind: input.kind,
		text: input.text.trim(),
		page: cleanPage(input.page),
		appVersion: appVersion.slice(0, 40)
	});
	const admins = await db
		.select({ id: persons.id })
		.from(persons)
		.where(and(eq(persons.systemAdmin, true), eq(persons.status, 'active')));
	await notify(
		admins.map((a) => a.id),
		{ kind: 'rueckmeldung', label: 'Neue Rückmeldung', link: LINK, areaId: null, nurNeu: true },
		personId
	);
	return { ok: true };
}

export function listFeedback() {
	return db
		.select({
			id: feedback.id,
			kind: feedback.kind,
			text: feedback.text,
			page: feedback.page,
			appVersion: feedback.appVersion,
			createdAt: feedback.createdAt,
			doneAt: feedback.doneAt,
			name: persons.displayName
		})
		.from(feedback)
		.leftJoin(persons, eq(persons.id, feedback.personId))
		.orderBy(sql`${feedback.doneAt} is not null`, desc(feedback.createdAt))
		.limit(LIST_LIMIT);
}

export async function countOpen(): Promise<number> {
	const [r] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(feedback)
		.where(sql`${feedback.doneAt} is null`);
	return r?.n ?? 0;
}

/** Erledigt bzw. wieder offen; false, wenn es die Rückmeldung nicht gibt. */
export async function setDone(id: string, done: boolean): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const r = await db
		.update(feedback)
		.set({ doneAt: done ? sql`coalesce(${feedback.doneAt}, now())` : null })
		.where(eq(feedback.id, id))
		.returning({ id: feedback.id });
	return r.length > 0;
}

export async function deleteFeedback(
	id: string,
	actor: { personId: string; ip: string }
): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const r = await db.delete(feedback).where(eq(feedback.id, id)).returning({ id: feedback.id });
	if (!r.length) return false;
	await audit({
		category: 'admin',
		action: 'feedback.delete',
		actorId: actor.personId,
		entityType: 'feedback',
		entityId: id,
		ip: actor.ip
	});
	return true;
}

/** Löschfrist: erledigte Rückmeldungen nach KEEP_DONE_DAYS (Worker). */
export async function deleteOldFeedback(now = new Date()): Promise<number> {
	const before = new Date(now.getTime() - KEEP_DONE_DAYS * 86_400_000);
	const r = await db
		.delete(feedback)
		.where(and(isNotNull(feedback.doneAt), lt(feedback.doneAt, before)))
		.returning({ id: feedback.id });
	return r.length;
}
