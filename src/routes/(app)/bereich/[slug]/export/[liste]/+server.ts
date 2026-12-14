import { error } from '@sveltejs/kit';
import { csvFilename, toCsv } from '#lib/csv.ts';
import { validLookup } from '#lib/lager.ts';
import { audit } from '#lib/server/audit.ts';
import { areaFor } from '#lib/server/bereich.ts';
import {
	exportCarriers,
	exportItems,
	exportStock,
	isExportList,
	MAX_EXPORT_ROWS,
	TooManyRows,
	type Table
} from '#lib/server/export/listen.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import { filterFromParams } from '#lib/server/teile.ts';
import type { RequestHandler } from './$types';

/** Je Person ein Export gleichzeitig und höchstens 30 in 10 Minuten. */
const running = new Set<string>();
const limiter = new AttemptLimiter({ limit: 30, windowMs: 10 * 60_000 });

/**
 * Export einer Liste als CSV für Excel (Spec Kap. 6.1) mit den Filtern der Liste.
 * Alle Rollen des Bereichs (wie die Liste); jeder Export steht im Protokoll.
 */
export const GET: RequestHandler = async ({ locals, params, url, request, getClientAddress }) => {
	// Nur aus der App selbst oder direkt aufgerufen, nicht von fremden Seiten
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin' && site !== 'none') error(403, 'Nicht erlaubt.');
	if (request.method === 'HEAD') error(405, 'Nicht erlaubt.');
	const liste = params.liste;
	if (!isExportList(liste)) error(404, 'Nicht gefunden.');
	const { area, who } = await areaFor(locals, params.slug, 'lesen', getClientAddress());
	const sp = url.searchParams;

	if (running.has(who.personId)) error(429, 'Es läuft schon ein Export. Bitte kurz warten.');
	if (limiter.acquire(who.personId) > 0) error(429, 'Zu viele Exporte. Bitte später noch einmal.');
	running.add(who.personId);
	let table: Table;
	let filter: Record<string, unknown>;
	try {
		if (liste === 'teile') {
			const f = filterFromParams(sp);
			filter = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
			table = await exportItems(who.personId, area.id, { ...f, q: f.q || undefined });
		} else if (liste === 'mengen') {
			const q = (sp.get('q') ?? '').slice(0, 60).trim();
			filter = q ? { q } : {};
			table = await exportStock(who.personId, area.id, q);
		} else {
			const q = (sp.get('q') ?? '').slice(0, 40).trim();
			if (q && !validLookup(q)) error(400, 'Ungültige Eingabe.');
			const wo = sp.get('wo');
			const where = wo === 'lager' ? 'store' : wo === 'aussen' ? 'outside' : 'all';
			filter = { ...(q ? { q } : {}), ...(where !== 'all' ? { wo } : {}) };
			table = await exportCarriers(who.personId, area.id, { q: q || undefined, where });
		}
	} catch (e) {
		if (e instanceof TooManyRows)
			error(400, `Mehr als ${MAX_EXPORT_ROWS} Zeilen – bitte die Liste filtern.`);
		throw e;
	} finally {
		running.delete(who.personId);
	}

	await audit({
		category: 'admin',
		action: 'export.list',
		actorId: who.personId,
		areaId: area.id,
		entityType: 'area',
		entityId: area.id,
		details: { liste, filter, count: table.rows.length },
		ip: who.ip
	});
	return new Response(toCsv(table.header, table.rows), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="${csvFilename(liste, area.slug)}"`,
			'cache-control': 'no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
