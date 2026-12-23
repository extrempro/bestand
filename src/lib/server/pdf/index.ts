/**
 * Etiketten drucken (Spec Kap. 6.2): Auswahl der Fächer bzw. Träger über scoped()
 * (RLS), PDF in einem eigenen Thread. Höchstens ein Druck gleichzeitig, wenige
 * in der Warteschlange; sonst „später noch einmal“.
 */
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { and, asc, eq, sql } from 'drizzle-orm';
import { MAX_LABELS, type LabelFormat } from '../../etiketten.ts';
import { searchKey } from '../../lager.ts';
import { scoped } from '../db/index.ts';
import { carriers, carrierTypes, items, itemTypes, locations } from '../db/schema.ts';
import { isUuid } from '../lager.ts';
import type { Label } from './pdf.ts';

export type { Label };

/** Fächer eines Lagerblocks (optional eine Reihe), einer Fläche oder ein einzelnes Fach. */
export async function slotLabels(
	personId: string,
	areaId: string,
	locationId: string,
	row: number | null
): Promise<Label[] | null> {
	if (!isUuid(locationId)) return null;
	return scoped(personId, async (tx) => {
		const [loc] = await tx
			.select({
				id: locations.id,
				kind: locations.kind,
				label: locations.label,
				parentId: locations.parentId
			})
			.from(locations)
			.where(and(eq(locations.id, locationId), eq(locations.areaId, areaId)));
		if (!loc) return null;
		if (loc.kind === 'slot') {
			const [parent] = await tx
				.select({ label: locations.label })
				.from(locations)
				.where(and(eq(locations.id, loc.parentId!), eq(locations.areaId, areaId)));
			return [{ text: loc.label, note: parent?.label ?? '' }];
		}
		if (row !== null && loc.kind !== 'block') return null;
		const slots = await tx
			.select({ label: locations.label })
			.from(locations)
			.where(
				and(
					eq(locations.parentId, loc.id),
					eq(locations.areaId, areaId),
					row !== null ? eq(locations.row, row) : undefined
				)
			)
			.orderBy(asc(locations.sort))
			.limit(MAX_LABELS + 1);
		return slots.map((s) => ({ text: s.label, note: loc.label }));
	});
}

/** Ein Träger oder alle Träger, deren Kennung so beginnt (wie die Trägerliste). */
export async function carrierLabels(
	personId: string,
	areaId: string,
	opts: { id?: string; q?: string }
): Promise<Label[] | null> {
	if (opts.id !== undefined && !isUuid(opts.id)) return null;
	return scoped(personId, async (tx) => {
		const rows = await tx
			.select({ code: carriers.code, type: carrierTypes.name })
			.from(carriers)
			.innerJoin(carrierTypes, eq(carrierTypes.id, carriers.carrierTypeId))
			.where(
				and(
					eq(carriers.areaId, areaId),
					eq(carriers.active, true),
					opts.id ? eq(carriers.id, opts.id) : undefined,
					opts.q ? sql`${carriers.searchKey} like ${`${searchKey(opts.q)}%`}` : undefined
				)
			)
			.orderBy(asc(carriers.code))
			.limit(MAX_LABELS + 1);
		if (opts.id && !rows.length) return null;
		return rows.map((r) => ({ text: r.code, note: r.type }));
	});
}

/** Ein Teil (Etikett mit Kennung; Hinweis: Kürzel der Projekte seit 0.69.0, dann Art). */
export async function itemLabels(
	personId: string,
	areaId: string,
	id: string
): Promise<Label[] | null> {
	if (!isUuid(id)) return null;
	return scoped(personId, async (tx) => {
		const [r] = await tx
			.select({
				code: items.code,
				type: itemTypes.name,
				projects: sql<
					string | null
				>`(select string_agg(k.c, ', ' order by k.n) || case when max(k.alle) > 3 then ' +' || (max(k.alle) - 3) else '' end from (select l.short_code as c, row_number() over (order by l.short_code) as n, count(*) over () as alle from item_project ip join project_label l on l.project_id = ip.project_id where ip.item_id = ${items.id} and l.short_code is not null) k where k.n <= 3)`
			})
			.from(items)
			.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
			.where(and(eq(items.id, id), eq(items.areaId, areaId)));
		return r ? [{ text: r.code, note: [r.projects, r.type].filter(Boolean).join(' · ') }] : null;
	});
}

const WORKER = resolve(process.cwd(), 'src/lib/server/pdf/render-worker.ts');
/** Aufträge in der App insgesamt (laufend und wartend) */
const MAX_JOBS = 3;
const TIMEOUT_MS = 30_000;

export class BusyError extends Error {}

interface Job {
	personId: string;
	labels: Label[];
	format: LabelFormat;
	signal?: AbortSignal;
	ok: (pdf: Buffer) => void;
	fail: (err: unknown) => void;
}

const queue: Job[] = [];
const active = new Set<string>();
let busy = false;

function next(): void {
	if (busy) return;
	const job = queue.shift();
	if (!job) return;
	busy = true;
	const done = () => {
		busy = false;
		active.delete(job.personId);
		next();
	};
	if (job.signal?.aborted) {
		job.fail(new Error('abgebrochen'));
		done();
		return;
	}
	const w = new Worker(WORKER, {
		workerData: { labels: job.labels, format: job.format },
		resourceLimits: { maxOldGenerationSizeMb: 256 }
	});
	let finished = false;
	const finish = (err: unknown, pdf?: Buffer) => {
		if (finished) return;
		finished = true;
		clearTimeout(timer);
		job.signal?.removeEventListener('abort', onAbort);
		void w.terminate();
		if (pdf) job.ok(pdf);
		else job.fail(err);
		done();
	};
	// Verbindung abgebrochen: Thread sofort beenden
	const onAbort = () => finish(new Error('abgebrochen'));
	job.signal?.addEventListener('abort', onAbort, { once: true });
	const timer = setTimeout(
		() => finish(new Error('Zeitüberschreitung beim Etikettendruck')),
		TIMEOUT_MS
	);
	w.once('message', (m: { ok: boolean; pdf?: Uint8Array; error?: string }) =>
		m.ok && m.pdf
			? finish(null, Buffer.from(m.pdf))
			: finish(new Error(m.error ?? 'Etikettendruck fehlgeschlagen'))
	);
	w.once('error', (e) => finish(e));
	w.once('exit', () => finish(new Error('Etikettendruck beendet')));
}

/**
 * PDF im eigenen Thread erzeugen. Aufträge laufen nacheinander; je Person
 * höchstens einer, in der App höchstens drei. Bricht die Verbindung ab, endet
 * der Auftrag (wartend oder laufend).
 */
export function renderLabels(
	personId: string,
	labels: Label[],
	format: LabelFormat,
	signal?: AbortSignal
): Promise<Buffer> {
	if (active.has(personId) || active.size >= MAX_JOBS) {
		return Promise.reject(new BusyError('busy'));
	}
	active.add(personId);
	return new Promise<Buffer>((ok, fail) => {
		const job: Job = { personId, labels, format, signal, ok, fail };
		queue.push(job);
		signal?.addEventListener(
			'abort',
			() => {
				const i = queue.indexOf(job);
				if (i >= 0) {
					queue.splice(i, 1);
					active.delete(personId);
					fail(new Error('abgebrochen'));
				}
			},
			{ once: true }
		);
		next();
	});
}
