import { error, json } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { addTag } from '#lib/server/schlagworte.ts';
import type { RequestHandler } from './$types';

/**
 * Neues Schlagwort beim Erfassen und Ändern (seit 0.53.0): Bereichsverwaltung legt
 * an, „Bearbeiten“ schlägt vor. Gibt es ein gleiches, kommt dieses zurück.
 * Formular-POST (SvelteKit prüft die Herkunft), dazu Sec-Fetch-Site.
 */
export const POST: RequestHandler = async ({ request, locals, params, getClientAddress }) => {
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin') error(403, 'Nicht erlaubt.');
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
	const f = await readForm(request);
	const verwaltung = !!locals.principal?.roles.get(area.id)?.has('verwaltung');
	const r = await addTag(who, area.id, formText(f, 'schlagwort', 80), { proposal: !verwaltung });
	if (!r.ok)
		return json(
			{ fehler: r.errors.label ?? r.errors.gruppe ?? 'Nicht gespeichert.' },
			{ status: 400 }
		);
	return json({
		id: r.id,
		label: r.label,
		vorhanden: r.existing,
		vorgeschlagen: !verwaltung && !r.existing
	});
};
