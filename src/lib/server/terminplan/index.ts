/**
 * Terminplan-Schnittstelle (Spec Kap. 6.5, 10): Feldzuordnung (Einstellung der IT),
 * Abruf und Übernahme. Läuft über die Besitzer-Verbindung: die Einstellung und
 * die Abrufe sind keine Bereichsdaten; das Recht prüft die Route (System-Admin).
 * Ohne Bezug zu SvelteKit, damit der Worker ohne Build läuft.
 */
import { and, desc, eq, inArray, isNotNull, notInArray, sql } from 'drizzle-orm';
import {
	checkMapping,
	mapResponse,
	MappingError,
	plausible,
	type ImportResult,
	type Mapping
} from '../../terminplan.ts';
import { audit } from '../audit.ts';
import { db } from '../db/index.ts';
import { appSettings, importRuns, projects, scheduleEvents } from '../db/schema.ts';

const MAPPING_KEY = 'terminplan.mapping';
const REQUEST_KEY = 'terminplan.requested';
/** Größte Antwort der Schnittstelle */
export const MAX_BYTES = 10 * 1024 * 1024;
/** Regelmäßiger Abruf */
export const INTERVAL_MINUTES = 5;

export async function getMapping(): Promise<Mapping | null> {
	const [row] = await db.select().from(appSettings).where(eq(appSettings.key, MAPPING_KEY));
	return (row?.value as Mapping | undefined) ?? null;
}

export async function saveMapping(mapping: Mapping, actor: { personId: string; ip: string }) {
	await db
		.insert(appSettings)
		.values({ key: MAPPING_KEY, value: mapping, updatedBy: actor.personId })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value: mapping, updatedAt: sql`now()`, updatedBy: actor.personId }
		});
	await audit({
		category: 'admin',
		action: 'schedule.mapping_changed',
		actorId: actor.personId,
		details: { ...mapping },
		ip: actor.ip
	});
	await requestRun(actor);
}

/** „Jetzt abrufen“: der Worker holt beim nächsten Durchlauf (höchstens 1 Minute). */
export async function requestRun(actor: { personId: string; ip: string }) {
	await db
		.insert(appSettings)
		.values({ key: REQUEST_KEY, value: true, updatedBy: actor.personId })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value: true, updatedAt: sql`now()`, updatedBy: actor.personId }
		});
	await audit({
		category: 'admin',
		action: 'schedule.run_requested',
		actorId: actor.personId,
		ip: actor.ip
	});
}

export function listRuns(limit = 10) {
	return db.select().from(importRuns).orderBy(desc(importRuns.id)).limit(limit);
}

export async function scheduleStats() {
	const [p] = await db
		.select({
			imported: sql<number>`count(*) filter (where ${projects.source} = 'import')::int`,
			manual: sql<number>`count(*) filter (where ${projects.source} = 'manual' and ${projects.mergedIntoId} is null)::int`,
			ended: sql<number>`count(*) filter (where ${projects.ended})::int`
		})
		.from(projects);
	const [e] = await db
		.select({
			events: sql<number>`count(*)::int`,
			future: sql<number>`count(*) filter (where ${scheduleEvents.startsAt} >= now())::int`
		})
		.from(scheduleEvents);
	return { ...p, ...e };
}

// ---------------------------------------------------------------------------
// Abruf
// ---------------------------------------------------------------------------

export class FetchError extends Error {}

export interface FetchOptions {
	timeoutMs: number;
	maxBytes: number;
}
export type Fetcher = (url: string, token: string | null, o: FetchOptions) => Promise<unknown>;

/**
 * JSON holen: nur https (http nur für Tests auf demselben Rechner), keine
 * Weiterleitungen, Zeit- und Größengrenze. Die Adresse kommt aus der Konfiguration
 * des Servers (TERMINPLAN_URL), nicht aus der Oberfläche.
 */
export const fetchJson: Fetcher = async (url, token, o) => {
	const u = new URL(url);
	const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
	if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) {
		throw new FetchError('Nur https-Adressen.');
	}
	if (u.username || u.password) throw new FetchError('Adresse ohne Zugangsdaten angeben.');
	const res = await fetch(u, {
		redirect: 'manual',
		signal: AbortSignal.timeout(o.timeoutMs),
		headers: {
			accept: 'application/json',
			...(token ? { authorization: `Bearer ${token}` } : {})
		}
	}).catch((e: unknown) => {
		throw new FetchError(
			e instanceof Error && e.name === 'TimeoutError' ? 'Zeitüberschreitung.' : 'Nicht erreichbar.'
		);
	});
	const reject = async (msg: string): Promise<never> => {
		await res.body?.cancel().catch(() => undefined);
		throw new FetchError(msg);
	};
	if (res.status >= 300 && res.status < 400) await reject('Weiterleitung abgelehnt.');
	if (!res.ok) await reject(`Antwort ${res.status}.`);
	const length = Number(res.headers.get('content-length') ?? 0);
	if (length > o.maxBytes) await reject('Antwort zu groß.');
	const reader = res.body?.getReader();
	if (!reader) throw new FetchError('Leere Antwort.');
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > o.maxBytes) {
				await reader.cancel().catch(() => undefined);
				throw new FetchError('Antwort zu groß.');
			}
			chunks.push(value);
		}
	} catch (e) {
		if (e instanceof FetchError) throw e;
		// stockende Antwort: die Zeitgrenze bricht das Lesen ab
		throw new FetchError(
			e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
				? 'Zeitüberschreitung.'
				: 'Antwort abgebrochen.'
		);
	}
	try {
		return JSON.parse(Buffer.concat(chunks).toString('utf8'));
	} catch {
		throw new FetchError('Keine gültige JSON-Antwort.');
	}
};

/** Ist ein Abruf fällig (regelmäßig oder angefordert)? */
export async function runDue(now = new Date()): Promise<boolean> {
	const [last] = await db.select().from(importRuns).orderBy(desc(importRuns.id)).limit(1);
	const [req] = await db.select().from(appSettings).where(eq(appSettings.key, REQUEST_KEY));
	if (req?.value === true && (!last || req.updatedAt > last.startedAt)) return true;
	return !last || now.getTime() - last.startedAt.getTime() >= INTERVAL_MINUTES * 60_000;
}

export interface RunConfig {
	url: string;
	token: string | null;
	fetcher?: Fetcher;
}

/** Ein Abruf mit Übernahme; schreibt das Ergebnis in import_run. */
export async function runImport(cfg: RunConfig): Promise<{ ok: boolean; reason: string | null }> {
	const mapping = await getMapping();
	const [run] = await db.insert(importRuns).values({}).returning({ id: importRuns.id });
	await db
		.insert(appSettings)
		.values({ key: REQUEST_KEY, value: false })
		.onConflictDoUpdate({ target: appSettings.key, set: { value: false } });
	const finish = async (v: Partial<typeof importRuns.$inferInsert>) => {
		await db
			.update(importRuns)
			.set({ ...v, finishedAt: sql`now()` })
			.where(eq(importRuns.id, run.id));
	};
	if (!mapping) {
		await finish({ reason: 'Noch keine Feldzuordnung eingestellt.' });
		return { ok: false, reason: 'Noch keine Feldzuordnung eingestellt.' };
	}
	let result: ImportResult;
	try {
		const body = await (cfg.fetcher ?? fetchJson)(cfg.url, cfg.token, {
			timeoutMs: 30_000,
			maxBytes: MAX_BYTES
		});
		result = mapResponse(body, mapping);
	} catch (e) {
		const reason =
			e instanceof FetchError || e instanceof MappingError ? e.message : 'Unerwarteter Fehler.';
		// ohne Fehlerobjekt: es kann Daten der Schnittstelle enthalten
		if (!(e instanceof FetchError || e instanceof MappingError))
			console.error('Terminplan: Abruf fehlgeschlagen', e instanceof Error ? e.name : '');
		await finish({ reason });
		return { ok: false, reason };
	}
	const eventCount = result.projects.reduce((a, p) => a + (p.events?.length ?? 0), 0);
	const counts = {
		projects: result.projects.length,
		events: eventCount,
		skippedProjects: result.skipped.projects,
		skippedEvents: result.skipped.events
	};
	const [lastGood] = await db
		.select({ projects: importRuns.projects, events: importRuns.events })
		.from(importRuns)
		.where(and(eq(importRuns.applied, true), isNotNull(importRuns.events)))
		.orderBy(desc(importRuns.id))
		.limit(1);
	// Vergleich: Termine des letzten guten Abrufs, Projekte nach aktuellem Bestand
	const [{ active }] = await db
		.select({ active: sql<number>`count(*)::int` })
		.from(projects)
		.where(and(eq(projects.source, 'import'), eq(projects.ended, false)));
	const check = plausible(
		counts.projects,
		eventCount,
		lastGood || active
			? { projects: Math.max(active, lastGood?.projects ?? 0), events: lastGood?.events ?? 0 }
			: null
	);
	if (!check.ok) {
		await finish({ ...counts, ok: true, reason: `Nicht übernommen: ${check.reason}` });
		return { ok: false, reason: check.reason };
	}
	try {
		await applyImport(result);
	} catch (e) {
		console.error('Terminplan: Übernahme fehlgeschlagen', e instanceof Error ? e.name : '');
		const reason = 'Übernahme fehlgeschlagen; der alte Stand bleibt.';
		await finish({ ...counts, ok: true, reason });
		return { ok: false, reason };
	}
	await finish({ ...counts, ok: true, applied: true });
	return { ok: true, reason: null };
}

/** Ergebnis übernehmen (eine Transaktion). */
export async function applyImport(result: ImportResult): Promise<void> {
	await db.transaction(async (tx) => {
		const keys = result.projects.map((p) => p.key);
		const ids = new Map<string, string>();
		for (let i = 0; i < result.projects.length; i += 500) {
			const chunk = result.projects.slice(i, i + 500);
			const rows = await tx
				.insert(projects)
				.values(
					chunk.map((p) => ({
						source: 'import' as const,
						externalKey: p.key,
						title: p.title,
						subtitle: p.subtitle,
						category: p.category,
						ended: false,
						lastSeenAt: sql`now()`
					}))
				)
				.onConflictDoUpdate({
					target: projects.externalKey,
					set: {
						title: sql`excluded.title`,
						subtitle: sql`excluded.subtitle`,
						category: sql`excluded.category`,
						ended: false,
						lastSeenAt: sql`now()`,
						updatedAt: sql`now()`
					}
				})
				.returning({ id: projects.id, key: projects.externalKey });
			for (const r of rows) ids.set(r.key!, r.id);
		}
		// nicht mehr geliefert: beendet, Termine bleiben
		await tx
			.update(projects)
			.set({ ended: true, updatedAt: sql`now()` })
			.where(
				and(
					eq(projects.source, 'import'),
					eq(projects.ended, false),
					keys.length ? notInArray(projects.externalKey, keys) : undefined
				)
			);
		for (const p of result.projects) {
			// Terminliste fehlt in der Antwort: vorhandene Termine bleiben
			if (!p.events) continue;
			const projectId = ids.get(p.key)!;
			const eventKeys = p.events.map((e) => e.key);
			await tx
				.delete(scheduleEvents)
				.where(
					and(
						eq(scheduleEvents.projectId, projectId),
						eventKeys.length ? notInArray(scheduleEvents.externalKey, eventKeys) : undefined
					)
				);
			for (let i = 0; i < p.events.length; i += 1000) {
				await tx
					.insert(scheduleEvents)
					.values(
						p.events.slice(i, i + 1000).map((e) => ({
							projectId,
							externalKey: e.key,
							startsAt: e.start,
							endsAt: e.end,
							location: e.location,
							kind: e.kind
						}))
					)
					.onConflictDoUpdate({
						target: [scheduleEvents.projectId, scheduleEvents.externalKey],
						set: {
							startsAt: sql`excluded.starts_at`,
							endsAt: sql`excluded.ends_at`,
							location: sql`excluded.location`,
							kind: sql`excluded.kind`
						}
					});
			}
		}
	});
}

/*
 * Probeabruf (seit 0.63.0): eine Zuordnung ausprobieren, ohne sie zu speichern oder zu
 * übernehmen. Die Oberfläche legt die Anfrage ab, der Worker holt (dort liegen Adresse und
 * Zugang) und legt ein kleines Ergebnis ab: Zahlen, das erste Projekt und welche Felder leer
 * blieben. Keine Rohdaten der Antwort.
 */
const PROBE_REQ_KEY = 'terminplan.probe';
const PROBE_RES_KEY = 'terminplan.probe_result';

export interface ProbeErgebnis {
	angefordert: string;
	am: string;
	ok: boolean;
	grund: string | null;
	projekte: number;
	termine: number;
	uebersprungen: { projekte: number; termine: number };
	beispiel: {
		kennung: string;
		titel: string;
		untertitel: string | null;
		kategorie: string | null;
		termine: number;
		ersterBeginn: string | null;
		ort: string | null;
		art: string | null;
	} | null;
	/** Zugeordnete, aber freiwillige Felder, die in keinem Projekt oder Termin einen Wert hatten */
	leer: (keyof Mapping)[];
}

export async function requestProbe(mapping: Mapping, actor: { personId: string; ip: string }) {
	const value = { mapping, at: new Date().toISOString() };
	await db
		.insert(appSettings)
		.values({ key: PROBE_REQ_KEY, value, updatedBy: actor.personId })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value, updatedAt: sql`now()`, updatedBy: actor.personId }
		});
	await audit({
		category: 'admin',
		action: 'schedule.probe_requested',
		actorId: actor.personId,
		ip: actor.ip
	});
}

export async function getProbe(): Promise<{
	angefordert: string | null;
	ergebnis: ProbeErgebnis | null;
}> {
	const rows = await db
		.select()
		.from(appSettings)
		.where(inArray(appSettings.key, [PROBE_REQ_KEY, PROBE_RES_KEY]));
	const req = rows.find((r) => r.key === PROBE_REQ_KEY)?.value as { at?: unknown } | undefined;
	const res = rows.find((r) => r.key === PROBE_RES_KEY)?.value;
	return {
		angefordert: typeof req?.at === 'string' ? req.at : null,
		ergebnis: probeGueltig(res) ? res : null
	};
}

const FREIWILLIG = new Set([
	'projectSubtitle',
	'projectCategory',
	'eventEnd',
	'eventLocation',
	'eventKind'
]);
const zeitpunkt = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const textOderNull = (v: unknown) => v === null || typeof v === 'string';

/** Abgelegtes Ergebnis nur in der erwarteten Form zeigen (sonst wie „keins“). */
function probeGueltig(v: unknown): v is ProbeErgebnis {
	if (!v || typeof v !== 'object') return false;
	const e = v as Record<string, unknown>;
	const b = e.beispiel as Record<string, unknown> | null;
	const u = e.uebersprungen as Record<string, unknown> | null;
	return (
		zeitpunkt(e.am) &&
		typeof e.angefordert === 'string' &&
		typeof e.ok === 'boolean' &&
		textOderNull(e.grund) &&
		Number.isInteger(e.projekte) &&
		Number.isInteger(e.termine) &&
		!!u &&
		Number.isInteger(u.projekte) &&
		Number.isInteger(u.termine) &&
		Array.isArray(e.leer) &&
		e.leer.every((k) => typeof k === 'string' && FREIWILLIG.has(k)) &&
		(b === null ||
			(typeof b === 'object' &&
				typeof b.kennung === 'string' &&
				typeof b.titel === 'string' &&
				textOderNull(b.untertitel) &&
				textOderNull(b.kategorie) &&
				Number.isInteger(b.termine) &&
				(b.ersterBeginn === null || zeitpunkt(b.ersterBeginn)) &&
				textOderNull(b.ort) &&
				textOderNull(b.art)))
	);
}

/** Worker: offene Probe ausführen (vor dem regelmäßigen Abruf). */
export async function runProbeIfRequested(cfg: RunConfig): Promise<boolean> {
	const [req] = await db.select().from(appSettings).where(eq(appSettings.key, PROBE_REQ_KEY));
	const anfrage = req?.value as { mapping: Mapping; at: string } | undefined;
	if (!anfrage) return false;
	const [res] = await db.select().from(appSettings).where(eq(appSettings.key, PROBE_RES_KEY));
	if ((res?.value as ProbeErgebnis | undefined)?.angefordert === anfrage.at) return false;
	const leer = (): ProbeErgebnis => ({
		angefordert: anfrage.at,
		am: new Date().toISOString(),
		ok: false,
		grund: null,
		projekte: 0,
		termine: 0,
		uebersprungen: { projekte: 0, termine: 0 },
		beispiel: null,
		leer: []
	});
	let ergebnis = leer();
	// abgelegte Zuordnung noch einmal prüfen (sie kommt aus der Datenbank)
	const geprueft = checkMapping(
		Object.fromEntries(
			Object.entries(anfrage.mapping ?? {}).map(([k, v]) => [k, typeof v === 'string' ? v : ''])
		)
	);
	try {
		if (!geprueft.mapping) throw new MappingError('Die Zuordnung ist ungültig.');
		const body = await (cfg.fetcher ?? fetchJson)(cfg.url, cfg.token, {
			timeoutMs: 30_000,
			maxBytes: MAX_BYTES
		});
		const r = mapResponse(body, geprueft.mapping);
		const m = geprueft.mapping;
		const alle = r.projects.flatMap((p) => p.events ?? []);
		const fehlt: (keyof Mapping)[] = [];
		if (m.projectSubtitle && !r.projects.some((p) => p.subtitle)) fehlt.push('projectSubtitle');
		if (m.projectCategory && !r.projects.some((p) => p.category)) fehlt.push('projectCategory');
		if (m.eventEnd && !alle.some((e) => e.end)) fehlt.push('eventEnd');
		if (m.eventLocation && !alle.some((e) => e.location)) fehlt.push('eventLocation');
		if (m.eventKind && !alle.some((e) => e.kind)) fehlt.push('eventKind');
		const p = r.projects[0];
		const erster = p?.events?.length
			? p.events.reduce((a, e) => (e.start < a.start ? e : a), p.events[0])
			: null;
		ergebnis = {
			...ergebnis,
			ok: true,
			projekte: r.projects.length,
			termine: alle.length,
			uebersprungen: { projekte: r.skipped.projects, termine: r.skipped.events },
			beispiel: p
				? {
						kennung: p.key,
						titel: p.title,
						untertitel: p.subtitle,
						kategorie: p.category,
						termine: p.events?.length ?? 0,
						ersterBeginn: erster ? erster.start.toISOString() : null,
						ort: erster?.location ?? null,
						art: erster?.kind ?? null
					}
				: null,
			leer: fehlt
		};
	} catch (e) {
		ergebnis.grund =
			e instanceof FetchError || e instanceof MappingError ? e.message : 'Unerwarteter Fehler.';
		if (!(e instanceof FetchError || e instanceof MappingError))
			console.error('Terminplan: Probeabruf fehlgeschlagen', e instanceof Error ? e.name : '');
	}
	await db
		.insert(appSettings)
		.values({ key: PROBE_RES_KEY, value: ergebnis })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value: ergebnis, updatedAt: sql`now()` }
		});
	return true;
}
