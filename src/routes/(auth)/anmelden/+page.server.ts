import { redirect } from '@sveltejs/kit';
import { getEntraConfig, safeReturnTo } from '#lib/server/auth/entra.ts';
import { DENIED_MESSAGES } from '#lib/server/auth/entra-login.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const ziel = safeReturnTo(url.searchParams.get('ziel'));
	// Vorschau für System-Admins aus „Verwaltung › Darstellung“ (seit 0.58.0): sonst führt die
	// Seite Angemeldete weiter
	const vorschau = url.searchParams.get('vorschau') === '1' && !!locals.person?.systemAdmin;
	if (locals.person && !vorschau) redirect(303, ziel);
	const fehler = url.searchParams.get('fehler');
	return {
		ziel,
		vorschau,
		entra: getEntraConfig() !== null,
		meldung: fehler ? (DENIED_MESSAGES[fehler] ?? DENIED_MESSAGES.failed) : null
	};
};
