import { requirePrincipal } from '#lib/server/auth/access.ts';
import { fuehrungGesehen } from '#lib/server/fuehrung.ts';
import type { RequestHandler } from './$types';

/** Führung gesehen (nur die eigene Person). Fremde Herkunft lehnt SvelteKit ab (CSRF). */
export const POST: RequestHandler = async ({ locals }) => {
	const p = requirePrincipal(locals);
	await fuehrungGesehen(p.personId);
	return new Response(null, { status: 204 });
};
