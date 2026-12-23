import { areaFor } from '#lib/server/bereich.ts';
import {
	countRepairs,
	heute,
	listRepairs,
	repairStatusFromParam
} from '#lib/server/aenderungen.ts';
import type { PageServerLoad } from './$types';

/** Änderungsscheine des Bereichs (Spec Kap. 6.8): jede Rolle; offene zuerst. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const status = repairStatusFromParam(url.searchParams.get('status'));
	const meine = url.searchParams.get('meine') === '1';
	const tag = heute();
	const [liste, zahlen] = await Promise.all([
		listRepairs(who.personId, area.id, { status, mine: meine }),
		countRepairs(who.personId, area.id, meine)
	]);
	return {
		status,
		meine,
		zahlen,
		liste: liste.map((r) => ({
			...r,
			ueberfaellig: !!r.dueOn && r.status !== 'erledigt' && r.dueOn < tag,
			createdAt: r.createdAt.toISOString()
		}))
	};
};
