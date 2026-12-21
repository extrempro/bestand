import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { verwaltungStand } from '#lib/server/verwaltung-stand.ts';
import type { LayoutServerLoad } from './$types';

/**
 * Gesamte Verwaltung nur für System-Admins (jede Seite und Aktion prüft zusätzlich).
 * Der Stand speist Seitenmenü und Übersicht (seit 0.63.0).
 */
export const load: LayoutServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { stand: await verwaltungStand() };
};
