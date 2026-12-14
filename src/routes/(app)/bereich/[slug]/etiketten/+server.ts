import { error } from '@sveltejs/kit';
import { isLabelFormat, MAX_LABELS } from '#lib/etiketten.ts';
import { validLookup } from '#lib/lager.ts';
import { audit } from '#lib/server/audit.ts';
import { areaFor } from '#lib/server/bereich.ts';
import { BusyError, carrierLabels, renderLabels, slotLabels } from '#lib/server/pdf/index.ts';
import type { RequestHandler } from './$types';

/**
 * Etiketten als PDF (Spec Kap. 6.2). Parameter:
 * - `ort`: Lagerblock, Fläche oder Fach; bei Lagerblock optional `reihe`
 * - `traeger`: ein Träger, oder `q`: alle Träger, deren Kennung so beginnt
 * - `format`: gross | klein
 */
export const GET: RequestHandler = async ({ locals, params, url, getClientAddress }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
	const p = url.searchParams;
	const format = p.get('format') ?? 'gross';
	if (!isLabelFormat(format)) error(400, 'Unbekanntes Format.');

	let labels;
	let kind: 'slot' | 'carrier';
	if (p.has('ort')) {
		const reiheText = p.get('reihe') ?? '';
		const reihe = reiheText === '' ? null : /^\d{1,2}$/.test(reiheText) ? Number(reiheText) : NaN;
		if (Number.isNaN(reihe)) error(400, 'Ungültige Reihe.');
		labels = await slotLabels(who.personId, area.id, p.get('ort')!.slice(0, 40), reihe);
		kind = 'slot';
	} else if (p.has('traeger') || p.has('q')) {
		const q = (p.get('q') ?? '').trim();
		if (q && !validLookup(q)) error(400, 'Ungültige Eingabe.');
		labels = await carrierLabels(who.personId, area.id, {
			id: p.has('traeger') ? p.get('traeger')!.slice(0, 40) : undefined,
			q: q || undefined
		});
		kind = 'carrier';
	} else {
		error(400, 'Was soll gedruckt werden?');
	}
	if (!labels) error(404, 'Nicht gefunden.');
	if (!labels.length) error(400, 'Keine Etiketten zu drucken.');
	if (labels.length > MAX_LABELS) error(400, `Höchstens ${MAX_LABELS} Etiketten auf einmal.`);

	let pdf: Buffer;
	try {
		pdf = await renderLabels(labels, format);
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
		entityType: kind === 'slot' ? 'location' : 'carrier',
		details: { count: labels.length, format },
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
