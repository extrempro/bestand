import { areaFor } from '#lib/server/bereich.ts';
import { listRepairs } from '#lib/server/aenderungen.ts';
import type { PageServerLoad } from './$types';

/** Änderungsscheine des Bereichs (Spec Kap. 6.8): jede Rolle; offene zuerst. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	const status = url.searchParams.get('status') === 'alle' ? 'alle' : 'offen';
	const liste = await listRepairs(who.personId, area.id, { status });
	return { status, liste: liste.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
};
