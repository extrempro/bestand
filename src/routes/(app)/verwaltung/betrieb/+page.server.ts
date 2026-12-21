import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { betriebStand, betriebZugang, notfallStand } from '#lib/server/betrieb.ts';
import paket from '../../../../../package.json';
import type { PageServerLoad } from './$types';

/** Betrieb (seit 0.65.0): nur lesen. Nur System-Admins. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const [stand, notfall] = await Promise.all([betriebStand(), notfallStand()]);
	return {
		stand,
		notfall,
		version: paket.version,
		ueberwachung: betriebZugang() !== null
	};
};
