import { error } from '@sveltejs/kit';
import { isLabelFormat, MAX_LABELS } from '#lib/etiketten.ts';
import { validLookup } from '#lib/lager.ts';
import { audit } from '#lib/server/audit.ts';
import { areaFor, requireCarriers } from '#lib/server/bereich.ts';
import {
	BusyError,
	carrierLabels,
	itemLabels,
	renderLabels,
	slotLabels
} from '#lib/server/pdf/index.ts';
import type { RequestHandler } from './$types';

/**
 * Etiketten als PDF (Spec Kap. 6.2). Parameter:
 * - `ort`: Lagerblock, Fläche oder Fach; bei Lagerblock optional `reihe`
 * - `traeger`: ein Träger, oder `q`: alle Träger, deren Kennung so beginnt
 * - `format`: gross | klein
 */
export const GET: RequestHandler = async ({ locals, params, url, request, getClientAddress }) => {
	// Nur aus der App selbst (Formular) oder direkt aufgerufen, nicht von fremden Seiten
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin' && site !== 'none') error(403, 'Nicht erlaubt.');
	// HEAD würde das ganze PDF erzeugen, ohne es auszuliefern
	if (request.method === 'HEAD') error(405, 'Nicht erlaubt.');
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
	const p = url.searchParams;
	const format = p.get('format') ?? 'gross';
	if (!isLabelFormat(format)) error(400, 'Unbekanntes Format.');

	let labels;
	let kind: 'slot' | 'carrier' | 'item';
	let what: Record<string, string | number | null>;
	if (p.has('ort')) {
		const reiheText = p.get('reihe') ?? '';
		const reihe = reiheText === '' ? null : /^\d{1,2}$/.test(reiheText) ? Number(reiheText) : NaN;
		if (Number.isNaN(reihe)) error(400, 'Ungültige Reihe.');
		labels = await slotLabels(who.personId, area.id, p.get('ort')!.slice(0, 40), reihe);
		kind = 'slot';
		what = { ort: p.get('ort')!.slice(0, 40), reihe };
	} else if (p.has('teil')) {
		const teil = p.get('teil')!.slice(0, 40);
		labels = await itemLabels(who.personId, area.id, teil);
		kind = 'item';
		what = { teil };
	} else if (p.has('traeger') || p.has('q')) {
		requireCarriers(area);
		const q = (p.get('q') ?? '').trim();
		if (q && !validLookup(q)) error(400, 'Ungültige Eingabe.');
		labels = await carrierLabels(who.personId, area.id, {
			id: p.has('traeger') ? p.get('traeger')!.slice(0, 40) : undefined,
			q: q || undefined
		});
		kind = 'carrier';
		what = p.has('traeger') ? { traeger: p.get('traeger')!.slice(0, 40) } : { q };
	} else {
		error(400, 'Was soll gedruckt werden?');
	}
	if (!labels) error(404, 'Nicht gefunden.');
	if (!labels.length) error(400, 'Keine Etiketten zu drucken.');
	if (labels.length > MAX_LABELS) error(400, `Höchstens ${MAX_LABELS} Etiketten auf einmal.`);

	let pdf: Buffer;
	try {
		pdf = await renderLabels(who.personId, labels, format, request.signal);
	} catch (e) {
		if (e instanceof BusyError)
			error(503, 'Gerade laufen schon Druckaufträge. Bitte gleich noch einmal.');
		throw e;
	}
	await audit({
		category: 'admin',
		action: 'storage.labels_printed',
		actorId: who.personId,
		areaId: area.id,
		entityType: kind === 'slot' ? 'location' : kind,
		entityId: (what.ort ?? what.traeger ?? what.teil ?? undefined) as string | undefined,
		details: { ...what, count: labels.length, format },
		ip: who.ip
	});
	return new Response(new Uint8Array(pdf), {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': 'inline; filename="etiketten.pdf"',
			'cache-control': 'no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
