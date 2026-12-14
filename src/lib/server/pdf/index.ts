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
import { carriers, carrierTypes, locations } from '../db/schema.ts';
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

const WORKER = resolve(process.cwd(), 'src/lib/server/pdf/render-worker.ts');
const MAX_WAITING = 3;
let running: Promise<unknown> = Promise.resolve();
let waiting = 0;

export class BusyError extends Error {}

/** PDF im eigenen Thread erzeugen; Aufträge laufen nacheinander. */
export function renderLabels(labels: Label[], format: LabelFormat): Promise<Buffer> {
	if (waiting >= MAX_WAITING) return Promise.reject(new BusyError('busy'));
	waiting++;
	const job = running.then(
		() =>
			new Promise<Buffer>((ok, fail) => {
				const w = new Worker(WORKER, {
					workerData: { labels, format },
					resourceLimits: { maxOldGenerationSizeMb: 256 }
				});
				const timer = setTimeout(() => {
					void w.terminate();
					fail(new Error('Zeitüberschreitung beim Etikettendruck'));
				}, 60_000);
				w.once('message', (m: { ok: boolean; pdf?: Uint8Array; error?: string }) => {
					clearTimeout(timer);
					void w.terminate();
					if (m.ok && m.pdf) ok(Buffer.from(m.pdf));
					else fail(new Error(m.error ?? 'Etikettendruck fehlgeschlagen'));
				});
				w.once('error', (e) => {
					clearTimeout(timer);
					fail(e);
				});
			})
	);
	running = job.catch(() => undefined).finally(() => waiting--);
	return job;
}
