import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import type { PageServerLoad } from './$types';

/** Übersicht; der Stand kommt aus dem Layout. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return {};
};
