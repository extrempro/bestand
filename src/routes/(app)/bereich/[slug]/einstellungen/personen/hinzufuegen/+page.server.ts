import { areaFor } from '#lib/server/bereich.ts';
import { geben, suche } from '#lib/server/personen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Person suchen und eine Rolle in diesem Bereich geben (Bereichsverwaltung; seit 0.60.0). */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einrichten');
	return suche(who, url, area.id);
};

export const actions: Actions = {
	geben: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		return geben(request, who, area.id, `/bereich/${area.slug}/einstellungen/personen`);
	}
};
