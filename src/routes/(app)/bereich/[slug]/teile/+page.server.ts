import { featuresOf } from '#lib/bereich.ts';
import { areaFor } from '#lib/server/bereich.ts';
import { filterFromParams, formContext, listItems } from '#lib/server/teile.ts';
import { PAGE_SIZE } from '#lib/teile.ts';
import type { PageServerLoad } from './$types';

/** Teile eines Bereichs mit Suche und Filtern (Spec Kap. 6.1). */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	const sp = url.searchParams;
	const filter = filterFromParams(sp);
	const n = Math.min(Math.max(Number(sp.get('n')) || PAGE_SIZE, PAGE_SIZE), 500);
	const [ctx, list] = await Promise.all([
		formContext(who.personId, area.id),
		listItems(
			who.personId,
			area.id,
			{ ...filter, q: filter.q || undefined, carriers: featuresOf(area.profiles).carriers },
			n
		)
	]);
	return { filter, n, ctx, ...list };
};
