import { redirect } from '@sveltejs/kit';
import { getEntraConfig, safeReturnTo } from '#lib/server/auth/entra.ts';
import { DENIED_MESSAGES } from '#lib/server/auth/entra-login.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const ziel = safeReturnTo(url.searchParams.get('ziel'));
	if (locals.person) redirect(303, ziel);
	const fehler = url.searchParams.get('fehler');
	return {
		ziel,
		entra: getEntraConfig() !== null,
		meldung: fehler ? (DENIED_MESSAGES[fehler] ?? DENIED_MESSAGES.failed) : null
	};
};
