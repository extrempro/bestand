import { areaFor } from '#lib/server/bereich.ts';
import { entziehen } from '#lib/server/personen-aktionen.ts';
import { LISTE, listPersonen } from '#lib/server/personen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Personen des Bereichs (seit 0.60.0): nur die Bereichsverwaltung, nur dieser Bereich. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einrichten');
	const q = (url.searchParams.get('q') ?? '').slice(0, 60);
	const n = Number.parseInt(url.searchParams.get('n') ?? '', 10);
	const limit = Number.isFinite(n) && n > LISTE ? Math.min(n, 1000) : LISTE;
	const liste = await listPersonen({ q, nurBereich: area.id, limit });
	return { ...liste, q, limit, selbst: who.personId };
};

export const actions: Actions = {
	// Bereich aus der Adresse, nie aus dem Formular
	entziehen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		return entziehen(request, who, area.id);
	}
};
