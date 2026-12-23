/**
 * Projekte (Spec Kap. 6.5): lesen für jede Person mit einer Rolle; Projekte von
 * Hand anlegen, ändern und mit einem gelieferten Projekt zusammenführen nur die
 * Bereichsverwaltung (eines beliebigen Bereichs). Alles über scoped() (RLS).
 */
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { cleanLabel, searchKey } from '../../lager.ts';
import { KUERZEL_HILFE, parseKuerzel, parseTag } from '../../projekte.ts';
import { begriffe, ein } from '../../begriffe.ts';
import { audit } from '../audit.ts';
import { loadProjektBegriff } from '../begriffe.ts';
import { scoped } from '../db/index.ts';
import { projectLabels, projects, scheduleEvents } from '../db/schema.ts';
import { isUuid, type Errors, type Result, type Who } from '../lager.ts';

/** Suche: Groß-/Kleinschreibung egal, ohne Platzhalter der Datenbank. */
function likeTerm(q: string): string {
	return `%${cleanLabel(q, 60).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Titel, Untertitel oder Anfang des Kürzels */
const searchTerm = (q: string) =>
	sql`(${projects.title} ilike ${likeTerm(q)} or ${projects.subtitle} ilike ${likeTerm(q)}
		or exists (select 1 from project_label l where l.project_id = project.id and l.short_code ilike ${likeTerm(q).slice(1)}))`;

export async function listProjects(
	personId: string,
	opts: { q?: string; ended?: boolean; limit?: number }
) {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: projects.id,
				title: projects.title,
				subtitle: projects.subtitle,
				category: projects.category,
				source: projects.source,
				ended: projects.ended,
				code: projectLabels.shortCode,
				startsOn: projectLabels.startsOn,
				// Tabellenname ausdrücklich: drizzle schreibt Spalten der Auswahl ohne Join unqualifiziert,
				// „id“ träfe in der Unterabfrage sonst schedule_event.id (nächster Termin war immer leer)
				next: sql<Date | null>`(select min(e.starts_at) from schedule_event e where e.project_id = project.id and e.starts_at >= now())`
			})
			.from(projects)
			.leftJoin(projectLabels, eq(projectLabels.projectId, projects.id))
			.where(
				and(
					isNull(projects.mergedIntoId),
					opts.ended ? undefined : eq(projects.ended, false),
					opts.q ? searchTerm(opts.q) : undefined
				)
			)
			.orderBy(asc(projects.ended), asc(projects.title))
			.limit(opts.limit ?? 300)
	);
}

/** Zahlen für die Chips: laufende und alle (mit beendeten), mit Suche */
export async function countProjects(personId: string, q?: string) {
	return scoped(personId, async (tx) => {
		const [r] = await tx
			.select({
				laufend: sql<number>`count(*) filter (where not ${projects.ended})::int`,
				alle: sql<number>`count(*)::int`
			})
			.from(projects)
			.where(and(isNull(projects.mergedIntoId), q ? searchTerm(q) : undefined));
		return r;
	});
}

export async function getProject(personId: string, id: string) {
	if (!isUuid(id)) return null;
	return scoped(personId, async (tx) => {
		const target = alias(projects, 'target');
		const [p] = await tx
			.select({
				id: projects.id,
				title: projects.title,
				subtitle: projects.subtitle,
				category: projects.category,
				source: projects.source,
				ended: projects.ended,
				lastSeenAt: projects.lastSeenAt,
				mergedIntoId: projects.mergedIntoId,
				mergedIntoTitle: target.title,
				code: projectLabels.shortCode,
				startsOn: projectLabels.startsOn
			})
			.from(projects)
			.leftJoin(projectLabels, eq(projectLabels.projectId, projects.id))
			.leftJoin(target, eq(target.id, projects.mergedIntoId))
			.where(eq(projects.id, id));
		if (!p) return null;
		const upcoming = await tx
			.select({
				id: scheduleEvents.id,
				start: scheduleEvents.startsAt,
				end: scheduleEvents.endsAt,
				location: scheduleEvents.location,
				kind: scheduleEvents.kind
			})
			.from(scheduleEvents)
			.where(and(eq(scheduleEvents.projectId, id), gte(scheduleEvents.startsAt, sql`now()`)))
			.orderBy(asc(scheduleEvents.startsAt))
			.limit(100);
		const [{ past, last }] = await tx
			.select({
				past: sql<number>`count(*)::int`,
				last: sql<Date | null>`max(${scheduleEvents.startsAt})`
			})
			.from(scheduleEvents)
			.where(and(eq(scheduleEvents.projectId, id), sql`${scheduleEvents.startsAt} < now()`));
		return { project: p, upcoming, past, last };
	});
}

interface ProjectInput {
	title: string;
	subtitle: string;
	category: string;
}

function checkInput(input: ProjectInput): {
	errors: Errors;
	values?: { title: string; subtitle: string | null; category: string | null };
} {
	const title = cleanLabel(input.title, 121);
	const errors: Errors = {};
	const len = Array.from(title).length;
	if (len < 2 || len > 120) errors.title = 'Bitte 2 bis 120 Zeichen.';
	if (!searchKey(title)) errors.title = 'Bitte einen Titel mit Buchstaben oder Ziffern.';
	if (Object.keys(errors).length) return { errors };
	return {
		errors,
		values: {
			title,
			subtitle: cleanLabel(input.subtitle, 160) || null,
			category: cleanLabel(input.category, 60) || null
		}
	};
}

export interface LabelInput {
	code: string;
	startsOn: string;
}

function checkLabel(input: LabelInput) {
	const errors: Errors = {};
	const code = parseKuerzel(input.code);
	const startsOn = parseTag(input.startsOn);
	if (code === null) errors.code = KUERZEL_HILFE;
	if (startsOn === null) errors.startsOn = 'Bitte ein gültiges Datum.';
	return { errors, values: { shortCode: code || null, startsOn: startsOn || null } };
}

const pgCode = (err: unknown) => {
	const e = err as { code?: string; cause?: { code?: string } };
	return e?.cause?.code ?? e?.code;
};
const codeTaken = async () => ({
	code: `Dieses Kürzel hat schon ${ein(begriffe(null, await loadProjektBegriff()).projekt)}.`
});

export async function createManualProject(
	who: Who,
	input: ProjectInput & Partial<LabelInput>
): Promise<Result<{ id: string }>> {
	const c = checkInput(input);
	const l = checkLabel({ code: input.code ?? '', startsOn: input.startsOn ?? '' });
	const errors = { ...c.errors, ...l.errors };
	if (!c.values || Object.keys(errors).length) return { ok: false, errors };
	const row = await scoped(who.personId, async (tx) => {
		const [p] = await tx
			.insert(projects)
			.values({ source: 'manual', ...c.values! })
			.returning({ id: projects.id });
		if (l.values.shortCode || l.values.startsOn)
			await tx.insert(projectLabels).values({ projectId: p.id, ...l.values });
		return p;
	}).catch((err) => {
		if (pgCode(err) === '23505') return null;
		throw err;
	});
	if (!row) return { ok: false, errors: await codeTaken() };
	await audit({
		category: 'admin',
		action: 'project.created',
		actorId: who.personId,
		entityType: 'project',
		entityId: row.id,
		details: { title: c.values.title },
		ip: who.ip
	});
	return { ok: true, id: row.id };
}

/** Wort für „Projekt“ aus der Verwaltung (Meldungen). */
const projektWort = async () => begriffe(null, await loadProjektBegriff()).projekt.ein;

export async function updateManualProject(
	who: Who,
	id: string,
	input: ProjectInput & { ended: boolean }
): Promise<Result> {
	if (!isUuid(id))
		return { ok: false, errors: { title: `${await projektWort()} nicht gefunden.` } };
	const c = checkInput(input);
	if (!c.values) return { ok: false, errors: c.errors };
	const rows = await scoped(who.personId, (tx) =>
		tx
			.update(projects)
			.set({ ...c.values!, ended: input.ended, updatedAt: sql`now()` })
			.where(and(eq(projects.id, id), eq(projects.source, 'manual'), isNull(projects.mergedIntoId)))
			.returning({ id: projects.id })
	);
	if (!rows.length)
		return {
			ok: false,
			errors: { title: `${await projektWort()} nicht gefunden oder nicht änderbar.` }
		};
	await audit({
		category: 'admin',
		action: 'project.changed',
		actorId: who.personId,
		entityType: 'project',
		entityId: id,
		details: { title: c.values.title, ended: input.ended },
		ip: who.ip
	});
	return { ok: true };
}

/** Kürzel und Stichtag setzen, auch bei gelieferten Projekten (Bereichsverwaltung, seit 0.69.0). */
export async function labelProject(who: Who, id: string, input: LabelInput): Promise<Result> {
	const nichtDa = async () => ({
		ok: false as const,
		errors: { code: `${await projektWort()} nicht gefunden oder nicht änderbar.` }
	});
	if (!isUuid(id)) return nichtDa();
	const l = checkLabel(input);
	if (Object.keys(l.errors).length) return { ok: false, errors: l.errors };
	try {
		const rows = await scoped(who.personId, (tx) =>
			tx
				.insert(projectLabels)
				.values({ projectId: id, ...l.values })
				.onConflictDoUpdate({
					target: projectLabels.projectId,
					set: { ...l.values, updatedAt: sql`now()` }
				})
				.returning({ id: projectLabels.projectId })
		);
		if (!rows.length) return nichtDa();
	} catch (err) {
		const code = pgCode(err);
		if (code === '23505') return { ok: false, errors: await codeTaken() };
		// zusammengeführt, unbekannt oder kein Recht (Richtlinie)
		if (code === '23514' || code === '23503' || code === '42501') return nichtDa();
		throw err;
	}
	await audit({
		category: 'admin',
		action: 'project.labelled',
		actorId: who.personId,
		entityType: 'project',
		entityId: id,
		details: { code: l.values.shortCode, date: l.values.startsOn },
		ip: who.ip
	});
	return { ok: true };
}

/** Gibt es überhaupt gelieferte Projekte? Sonst ist Zusammenführen sinnlos (seit 0.68.0). */
export async function hasImported(personId: string) {
	const rows = await scoped(personId, (tx) =>
		tx.select({ id: projects.id }).from(projects).where(eq(projects.source, 'import')).limit(1)
	);
	return rows.length > 0;
}

/** Gelieferte Projekte als Ziel einer Zusammenführung. */
export function mergeTargets(personId: string, q: string) {
	return scoped(personId, (tx) =>
		tx
			.select({
				id: projects.id,
				title: projects.title,
				subtitle: projects.subtitle,
				ended: projects.ended
			})
			.from(projects)
			.where(
				and(
					eq(projects.source, 'import'),
					q ? sql`${projects.title} ilike ${likeTerm(q)}` : undefined
				)
			)
			.orderBy(asc(projects.ended), desc(projects.lastSeenAt), asc(projects.title))
			.limit(50)
	);
}

/**
 * Projekt von Hand mit einem gelieferten zusammenführen: es verschwindet aus den
 * Listen und verweist auf das gelieferte. Zuordnungen von Teilen gehen in allen Bereichen
 * mit über, Kürzel und Stichtag, wenn das gelieferte keine hat (Trigger in Migration 0038).
 */
export async function mergeProject(who: Who, id: string, targetId: string): Promise<Result> {
	if (!isUuid(id) || !isUuid(targetId))
		return { ok: false, errors: { target: `${await projektWort()} nicht gefunden.` } };
	const res = await scoped(who.personId, async (tx) => {
		const [target] = await tx
			.select({ id: projects.id })
			.from(projects)
			.where(and(eq(projects.id, targetId), eq(projects.source, 'import')));
		if (!target)
			return `Bitte ${ein(begriffe(null, await loadProjektBegriff()).projekt, 'akk')} aus dem Terminplan wählen.`;
		const rows = await tx
			.update(projects)
			.set({ mergedIntoId: targetId, updatedAt: sql`now()` })
			.where(and(eq(projects.id, id), eq(projects.source, 'manual'), isNull(projects.mergedIntoId)))
			.returning({ id: projects.id });
		return rows.length ? null : `${await projektWort()} nicht gefunden oder schon zusammengeführt.`;
	});
	if (res) return { ok: false, errors: { target: res } };
	await audit({
		category: 'admin',
		action: 'project.merged',
		actorId: who.personId,
		entityType: 'project',
		entityId: id,
		details: { into: targetId },
		ip: who.ip
	});
	return { ok: true };
}
