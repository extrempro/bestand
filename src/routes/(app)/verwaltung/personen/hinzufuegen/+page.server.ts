import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { geben, suche } from '#lib/server/personen-aktionen.ts';
import { listAreas } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

/** Person suchen und eine Rolle geben (System-Admins, jeder Bereich; seit 0.60.0). */
export const load: PageServerLoad = async ({ locals, url }) => {
	const p = requireSystemAdmin(locals);
	const areas = await listAreas();
	const bereich = areas.find((a) => a.id === url.searchParams.get('bereich'))?.id ?? null;
	return {
		...(await suche({ personId: p.personId, ip: '' }, url, bereich)),
		bereich,
		bereiche: areas.map((a) => ({ id: a.id, name: a.name }))
	};
};

export const actions: Actions = {
	geben: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		// Bereich aus dem Formular: System-Admins dürfen jeden
		return geben(
			request,
			{ personId: p.personId, ip: getClientAddress() },
			null,
			'/verwaltung/personen/{id}'
		);
	}
};
