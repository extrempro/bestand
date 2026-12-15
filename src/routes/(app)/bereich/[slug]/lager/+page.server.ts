import { featuresOf } from '#lib/bereich.ts';
import { redirect } from '@sveltejs/kit';
import { validLookup } from '#lib/lager.ts';
import { listCarriers, listStorage, lookup } from '#lib/server/lager.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, locals, url }) => {
	const { area } = await parent();
	const personId = locals.principal!.personId;
	const q = (url.searchParams.get('q') ?? '').trim();
	const mitTraegern = featuresOf(area.profiles).carriers;
	let treffer: Awaited<ReturnType<typeof lookup>> | null = null;
	let fehler = '';
	if (q) {
		if (!validLookup(q))
			fehler = 'Bitte nur Buchstaben, Ziffern, Leerzeichen und Bindestrich, höchstens 40 Zeichen.';
		else {
			treffer = await lookup(personId, area.id, q);
			// ohne Profil „Träger“ nur Fächer
			if (!mitTraegern) treffer = treffer.filter((t) => t.kind === 'slot');
			// Genau ein Treffer: direkt öffnen
			if (treffer.length === 1) {
				const t = treffer[0];
				redirect(
					303,
					t.kind === 'slot'
						? `/bereich/${area.slug}/lager/fach/${t.id}`
						: `/bereich/${area.slug}/traeger/${t.id}`
				);
			}
		}
	}
	const [{ summaries, total }, aussen] = await Promise.all([
		listStorage(personId, area.id),
		mitTraegern ? listCarriers(personId, area.id, { where: 'outside' }) : []
	]);
	return { q, treffer, fehler, summaries, total, aussen };
};
