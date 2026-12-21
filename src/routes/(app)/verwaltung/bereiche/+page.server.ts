import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { bereicheMitStand } from '#lib/server/verwaltung.ts';
import type { PageServerLoad } from './$types';

/** Bereiche als Tabelle (seit 0.63.0); Anlegen und Bearbeiten auf eigenen Seiten. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { areas: await bereicheMitStand() };
};
