import { mayInArea } from '#lib/server/auth/access.ts';
import { featuresOf } from '#lib/bereich.ts';
import { areaFor } from '#lib/server/bereich.ts';
import {
	countItems,
	filterFromParams,
	formContext,
	listItems,
	sortFromParams
} from '#lib/server/teile.ts';
import { usedProjects } from '#lib/server/projektzuordnung.ts';
import { PAGE_SIZE } from '#lib/teile.ts';
import type { PageServerLoad } from './$types';

/** Teile eines Bereichs mit Suche und Filtern (Spec Kap. 6.1). */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	const sp = url.searchParams;
	const filter = filterFromParams(sp);
	const n = Math.min(Math.max(Number(sp.get('n')) || PAGE_SIZE, PAGE_SIZE), 500);
	// Gäste sortieren nicht nach Änderungsdatum (verrät, wann zuletzt bewegt; seit 0.66.2)
	const gewaehlt = sortFromParams(sp);
	const sort =
		gewaehlt === 'geaendert' && !mayInArea(locals.principal, area.id, 'einsehen')
			? 'kennung'
			: gewaehlt;
	const f = { ...filter, q: filter.q || undefined, carriers: featuresOf(area.profiles).carriers };
	const [ctx, list, zahlen, projekte] = await Promise.all([
		formContext(who.personId, area.id),
		listItems(who.personId, area.id, f, n, sort),
		countItems(who.personId, area.id, f),
		usedProjects(who.personId, area.id)
	]);
	return { projekte, filter, sort, n, ctx, zahlen, ...list };
};
