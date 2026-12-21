import { error } from '@sveltejs/kit';
import { CSV_BOM, csvFilename, csvLine, toCsv } from '#lib/csv.ts';
import { audit } from '#lib/server/audit.ts';
import { featuresOf } from '#lib/bereich.ts';
import { areaFor, requireCarriers } from '#lib/server/bereich.ts';
import { carrierFilterFromParams } from '#lib/server/lager.ts';
import {
	exportCarriers,
	exportStock,
	ITEM_BATCH,
	itemExportBatch,
	itemExportPlan,
	isExportList,
	MAX_EXPORT_ROWS,
	TooManyRows,
	type Table
} from '#lib/server/export/listen.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import { filterFromParams } from '#lib/server/teile.ts';
import type { RequestHandler } from './$types';

/**
 * Je Person ein Export gleichzeitig und höchstens 30 in 10 Minuten; für alle
 * zusammen höchstens MAX_RUNNING gleichzeitig (Speicher der App).
 */
const running = new Set<string>();
const MAX_RUNNING = 2;
const EXPORT_TIMEOUT_MS = 120_000;
const limiter = new AttemptLimiter({ limit: 30, windowMs: 10 * 60_000 });

const HEADERS = (liste: string, slug: string) => ({
	'content-type': 'text/csv; charset=utf-8',
	'content-disposition': `attachment; filename="${csvFilename(liste, slug)}"`,
	'cache-control': 'no-store',
	'x-content-type-options': 'nosniff'
});

/**
 * Export einer Liste als CSV für Excel (Spec Kap. 6.1) mit den Filtern der Liste.
 * Alle Rollen des Bereichs (wie die Liste); jeder Export steht im Protokoll.
 * Teile werden in Blöcken als Stream ausgegeben.
 */
export const GET: RequestHandler = async ({ locals, params, url, request, getClientAddress }) => {
	// Nur aus der App selbst oder direkt aufgerufen, nicht von fremden Seiten
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin' && site !== 'none') error(403, 'Nicht erlaubt.');
	if (request.method === 'HEAD') error(405, 'Nicht erlaubt.');
	const liste = params.liste;
	if (!isExportList(liste)) error(404, 'Nicht gefunden.');
	const { area, who } = await areaFor(locals, params.slug, 'exportieren', getClientAddress());
	const sp = url.searchParams;
	const mitTraegern = featuresOf(area.profiles).carriers;
	if (liste === 'traeger') requireCarriers(area);

	if (running.has(who.personId)) error(429, 'Es läuft schon ein Export. Bitte kurz warten.');
	if (running.size >= MAX_RUNNING)
		error(429, 'Gerade laufen andere Exporte. Bitte gleich noch einmal.');
	if (limiter.acquire(who.personId) > 0) error(429, 'Zu viele Exporte. Bitte später noch einmal.');
	running.add(who.personId);
	const fertig = () => running.delete(who.personId);
	const protokoll = (filter: Record<string, unknown>, n: number) =>
		audit({
			category: 'admin',
			action: 'export.list',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'area',
			entityId: area.id,
			details: { liste, filter, count: n },
			ip: who.ip
		});

	try {
		if (liste === 'teile') {
			const f = filterFromParams(sp);
			const filter = { ...f, q: f.q || undefined, carriers: mitTraegern };
			const plan = await itemExportPlan(who.personId, area.id, filter);
			if (plan.total > MAX_EXPORT_ROWS)
				error(400, `Mehr als ${MAX_EXPORT_ROWS} Zeilen – bitte die Liste filtern.`);
			await protokoll(Object.fromEntries(Object.entries(f).filter(([, v]) => v)), plan.total);
			const enc = new TextEncoder();
			let pos = 0;
			let ende = false;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const schluss = () => {
				ende = true;
				clearTimeout(timer);
				fertig();
			};
			const stream = new ReadableStream<Uint8Array>({
				start(c) {
					c.enqueue(enc.encode(CSV_BOM + csvLine(plan.header)));
					// Wer nicht weiterliest, gibt den Platz nach EXPORT_TIMEOUT_MS frei
					timer = setTimeout(() => {
						if (ende) return;
						schluss();
						c.error(new Error('Zeit für den Export überschritten'));
					}, EXPORT_TIMEOUT_MS);
				},
				async pull(c) {
					if (ende) return;
					try {
						const ids = plan.ids.slice(pos, pos + ITEM_BATCH);
						const rows = await itemExportBatch(who.personId, area.id, plan.defs, ids);
						if (ende) return;
						if (rows.length) c.enqueue(enc.encode(rows.map(csvLine).join('')));
						pos += ITEM_BATCH;
						if (pos >= plan.ids.length) {
							schluss();
							c.close();
						}
					} catch (e) {
						schluss();
						c.error(e);
					}
				},
				cancel() {
					if (!ende) schluss();
				}
			});
			return new Response(stream, { headers: HEADERS(liste, area.slug) });
		}

		let table: Table;
		let filter: Record<string, unknown>;
		if (liste === 'mengen') {
			const q = (sp.get('q') ?? '').slice(0, 60).trim();
			const unter = sp.get('unter') === '1';
			filter = { ...(q ? { q } : {}), ...(unter ? { unter } : {}) };
			table = await exportStock(who.personId, area.id, q, unter);
		} else {
			const { gueltig, ...f } = carrierFilterFromParams(sp);
			if (!gueltig) error(400, 'Ungültige Eingabe.');
			// Protokoll: nur gesetzte Filter
			filter = Object.fromEntries(
				Object.entries({
					q: f.q,
					wo: f.where !== 'all' ? f.where : undefined,
					typ: f.typeId,
					ort: f.ort
				}).filter(([, v]) => v !== undefined)
			);
			table = await exportCarriers(who.personId, area.id, f);
		}
		fertig();
		await protokoll(filter, table.rows.length);
		return new Response(toCsv(table.header, table.rows), { headers: HEADERS(liste, area.slug) });
	} catch (e) {
		fertig();
		if (e instanceof TooManyRows)
			error(400, `Mehr als ${MAX_EXPORT_ROWS} Zeilen – bitte die Liste filtern.`);
		throw e;
	}
};
