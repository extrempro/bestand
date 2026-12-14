import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import type { LayoutServerLoad } from './$types';

/** Gesamte Verwaltung nur für System-Admins (jede Seite und Aktion prüft zusätzlich). */
export const load: LayoutServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return {};
};
