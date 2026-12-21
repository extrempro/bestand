import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { countStock, createStockItem, listStock } from '#lib/server/mengen.ts';
import { formContext } from '#lib/server/teile.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Mengenartikel (Spec Kap. 1.2): Liste, Bestand gesamt, Mindestbestand. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const q = (url.searchParams.get('q') ?? '').slice(0, 60).trim();
	const unter = url.searchParams.get('unter') === '1';
	const [liste, zahlen, ctx] = await Promise.all([
		listStock(who.personId, area.id, q, unter),
		countStock(who.personId, area.id, q),
		formContext(who.personId, area.id)
	]);
	return { q, unter, liste, zahlen, types: ctx.types };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const f = await readForm(request);
		const input = {
			typeId: formText(f, 'art', 40),
			title: formText(f, 'titel', 300),
			unit: formText(f, 'einheit', 40),
			min: formText(f, 'mindest', 12)
		};
		const r = await createStockItem(who, area.id, input);
		if (!r.ok) return fail(400, { ...input, fehler: r.errors });
		redirect(303, resolve('/(app)/bereich/[slug]/mengen/[id]', { slug: params.slug, id: r.id }));
	}
};
