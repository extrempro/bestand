import { mayInArea } from '#lib/server/auth/access.ts';
import { error, fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { myLists } from '#lib/server/merklisten.ts';
import { bookStock, getStock } from '#lib/server/mengen.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const [d, merklisten] = await Promise.all([
		getStock(who.personId, area.id, params.id),
		mayInArea(locals.principal, area.id, 'merken') ? myLists(who.personId, area.id) : []
	]);
	if (!d) error(404, 'Nicht gefunden.');
	return { ...d, merklisten };
};

export const actions: Actions = {
	buchen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'lagern', getClientAddress());
		if (!(await getStock(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const input = {
			place: formText(f, 'fach', 60),
			qty: formText(f, 'menge', 12),
			direction: formText(f, 'richtung', 4) === 'out' ? ('out' as const) : ('in' as const),
			note: formText(f, 'notiz', 300)
		};
		const r = await bookStock(who, area.id, params.id, input);
		if (!r.ok) return fail(400, { ...input, fehler: r.errors });
		return { meldung: input.direction === 'out' ? 'Abgang gebucht.' : 'Zugang gebucht.' };
	}
};
