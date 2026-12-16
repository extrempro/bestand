import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Mit genau einem Bereich (und ohne Verwaltung) gleich dorthin. */
export const load: PageServerLoad = async ({ parent }) => {
	const { areas, systemAdmin } = await parent();
	if (areas.length === 1 && !systemAdmin) redirect(303, `/bereich/${areas[0].slug}/teile`);
};
