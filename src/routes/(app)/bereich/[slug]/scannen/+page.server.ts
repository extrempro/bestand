import { areaFor } from '#lib/server/bereich.ts';
import type { PageServerLoad } from './$types';

/** Übersicht nur mit Lager-Recht (umfasst Bearbeiten und Transport); sonst 403, fremd 404. */
export const load: PageServerLoad = async ({ locals, params }) => {
	await areaFor(locals, params.slug, 'lagern');
	return {};
};
