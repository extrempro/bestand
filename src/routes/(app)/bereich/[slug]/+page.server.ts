import { featuresOf } from '#lib/bereich.ts';
import { carrierStats, listStorage } from '#lib/server/lager.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, locals }) => {
	const { area } = await parent();
	const personId = locals.principal!.personId;
	const [{ total }, types] = await Promise.all([
		listStorage(personId, area.id),
		featuresOf(area.profiles).carriers ? carrierStats(personId, area.id) : []
	]);
	return {
		frei: total.free,
		gesamt: total.total,
		imLager: types.reduce((a, t) => a + t.inStore, 0),
		traeger: types.reduce((a, t) => a + t.total, 0)
	};
};
