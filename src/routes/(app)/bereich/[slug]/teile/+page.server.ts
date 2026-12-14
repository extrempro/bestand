import { areaFor } from '#lib/server/bereich.ts';
import { formContext, listItems } from '#lib/server/teile.ts';
import { PAGE_SIZE } from '#lib/teile.ts';
import type { PageServerLoad } from './$types';

/** Teile eines Bereichs mit Suche und Filtern (Spec Kap. 6.1). */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	const sp = url.searchParams;
	const text = (k: string, max = 60) => (sp.get(k) ?? '').slice(0, max).trim();
	const filter = {
		q: text('q'),
		typeId: text('art', 40),
		status: text('status', 10),
		tagId: text('tag', 40),
		size: text('groesse', 10),
		attr:
			text('merkmal', 40) && text('wert')
				? { id: text('merkmal', 40), value: text('wert') }
				: undefined
	};
	const n = Math.min(Math.max(Number(sp.get('n')) || PAGE_SIZE, PAGE_SIZE), 500);
	const [ctx, list] = await Promise.all([
		formContext(who.personId, area.id),
		listItems(who.personId, area.id, { ...filter, q: filter.q || undefined }, n)
	]);
	return { filter, n, ctx, ...list };
};
