import { areaFor } from '#lib/server/bereich.ts';
import { carrierStats, listStorage } from '#lib/server/lager.ts';
import type { PageServerLoad } from './$types';

/** Warnhinweis unter diesem Anteil freier Plätze (Spec: Vorschlag, Standard 5 %). */
const WARN_SCHWELLE = 0.05;

export const load: PageServerLoad = async ({ params, locals }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	const personId = who.personId;
	const [{ summaries, total }, types] = await Promise.all([
		listStorage(personId, area.id),
		carrierStats(personId, area.id)
	]);
	const nutzbar = total.total - total.locked - total.parts;
	const anteil = nutzbar > 0 ? total.free / nutzbar : 0;
	return { summaries, total, types, anteil, warnung: nutzbar > 0 && anteil < WARN_SCHWELLE };
};
