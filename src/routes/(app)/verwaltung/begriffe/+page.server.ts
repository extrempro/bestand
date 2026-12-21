import { redirect } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import type { PageServerLoad } from './$types';

/** Seit 0.63.0 Teil von „Projekte und Terminplan“; alte Lesezeichen führen dorthin. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	redirect(308, '/verwaltung/terminplan');
};
