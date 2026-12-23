import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { listAreas } from '#lib/server/verwaltung.ts';
import { LISTE, listPersonen, PERSONEN_FILTER, type PersonenFilter } from '#lib/server/personen.ts';
import { isAreaRole } from '#lib/roles.ts';
import type { PageServerLoad } from './$types';

/** Verwaltung › Personen (seit 0.60.0): wer in welchem Bereich welche Rolle hat. Nur System-Admins. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const p = requireSystemAdmin(locals);
	const areas = await listAreas();
	const q = (url.searchParams.get('q') ?? '').slice(0, 60);
	const bereich = areas.find((a) => a.id === url.searchParams.get('bereich'))?.id ?? null;
	const rolleRoh = url.searchParams.get('rolle');
	const rolle = isAreaRole(rolleRoh) ? rolleRoh : null;
	const filterRoh = url.searchParams.get('filter') ?? 'alle';
	const filter = (PERSONEN_FILTER as readonly string[]).includes(filterRoh)
		? (filterRoh as PersonenFilter)
		: 'alle';
	const n = Number.parseInt(url.searchParams.get('n') ?? '', 10);
	const limit = Number.isFinite(n) && n > LISTE ? Math.min(n, 1000) : LISTE;
	const liste = await listPersonen({ q, areaId: bereich, role: rolle, filter, limit });
	return {
		...liste,
		q,
		bereich,
		rolle,
		filter,
		limit,
		geloescht: url.searchParams.get('geloescht') === '1',
		selbst: p.personId,
		bereiche: areas.map((a) => ({ id: a.id, name: a.name }))
	};
};
