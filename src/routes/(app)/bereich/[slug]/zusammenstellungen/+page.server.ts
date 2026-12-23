import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { createGroup, listGroups } from '#lib/server/zusammenstellungen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Zusammenstellungen (Spec Kap. 6.1): sehen alle Rollen außer Gast, anlegen Bearbeiten und Verwaltung. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	return { gruppen: await listGroups(who.personId, area.id) };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const name = formText(await readForm(request), 'name', 200);
		const r = await createGroup(who, area.id, name);
		if (!r.ok) return fail(400, { name, fehler: r.message });
		redirect(
			303,
			resolve('/(app)/bereich/[slug]/zusammenstellungen/[id]', { slug: params.slug, id: r.id })
		);
	}
};
