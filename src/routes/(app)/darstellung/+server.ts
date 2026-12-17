import { error, redirect } from '@sveltejs/kit';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { setzeDarstellung } from '#lib/server/darstellung.ts';
import { readForm } from '#lib/server/form.ts';
import { cleanPage } from '#lib/server/rueckmeldung.ts';
import type { RequestHandler } from './$types';

/**
 * Darstellung der eigenen Person ändern (Konto-Menü). Mit JavaScript ohne Seitenwechsel (204),
 * ohne zurück zur Seite (303, nur eigener Pfad). Fremde Herkunft lehnt SvelteKit ab (CSRF).
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const p = requirePrincipal(locals);
	const f = await readForm(request);
	if (!(await setzeDarstellung(p.personId, f.get('darstellung'))))
		error(400, 'Unbekannte Darstellung.');
	if (request.headers.get('x-bestand-hintergrund') === '1')
		return new Response(null, { status: 204 });
	const zurueck = cleanPage(typeof f.get('zurueck') === 'string' ? String(f.get('zurueck')) : null);
	redirect(303, zurueck ?? '/');
};
