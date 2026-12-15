import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { createRepair } from '#lib/server/aenderungen.ts';
import { readForm } from '#lib/server/form.ts';
import { getItem } from '#lib/server/teile.ts';
import type { Actions, PageServerLoad } from './$types';

/** Änderungsschein anlegen (Spec Kap. 6.8): Bearbeiten und Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	const it = await getItem(who.personId, area.id, url.searchParams.get('teil') ?? '');
	if (!it) error(404, 'Nicht gefunden.');
	return { teil: { id: it.item.id, code: it.item.code, title: it.item.title } };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, url, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const f = await readForm(request);
		const foto = f.get('foto');
		const r = await createRepair(
			who,
			area,
			{
				itemId: formText(f, 'teil', 40),
				description: formText(f, 'beschreibung', 4000),
				urgency: formText(f, 'dringlichkeit', 10),
				marks: formText(f, 'markierungen', 200_000),
				photo: foto instanceof File ? foto : null,
				form: f
			},
			process.env.ORIGIN?.trim() || url.origin
		);
		if (!r.ok)
			return fail(400, {
				errors: r.errors,
				werte: {
					beschreibung: formText(f, 'beschreibung', 2000),
					dringlichkeit: formText(f, 'dringlichkeit', 10)
				}
			});
		redirect(
			303,
			resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug: params.slug, id: r.id })
		);
	}
};
