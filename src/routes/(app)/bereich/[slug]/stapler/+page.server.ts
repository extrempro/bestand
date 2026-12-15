import { areaFor } from '#lib/server/bereich.ts';
import { listOrders } from '#lib/server/stapler.ts';
import type { PageServerLoad } from './$types';

/** Stapler-Aufträge (Spec Kap. 6.4): nur Rolle „Transport“. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'transport');
	return { auftraege: await listOrders(who.personId, area.id) };
};
