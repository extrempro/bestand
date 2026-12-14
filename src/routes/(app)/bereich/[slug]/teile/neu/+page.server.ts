import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { addPhoto, createItem, formContext } from '#lib/server/teile.ts';
import { formEcho, formErrors, readItemForm } from '#lib/server/teile-form.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Schnellerfassung eines Teils (Spec Kap. 6.1); Bearbeiten und Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	const ctx = await formContext(who.personId, area.id);
	const art = (url.searchParams.get('art') ?? '').slice(0, 40);
	return { ctx, art: ctx.types.some((t) => t.id === art) ? art : (ctx.types[0]?.id ?? '') };
};

export const actions: Actions = {
	default: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const f = await readForm(request);
		const typeId = formText(f, 'art', 40);
		const r = await createItem(who, area.id, typeId, formText(f, 'kennung', 40), readItemForm(f));
		if (!r.ok) return fail(400, { werte: formEcho(f), fehler: formErrors(r.errors) });
		const foto = f.get('foto');
		let fotoFehler = '';
		if (foto instanceof File && foto.size > 0) {
			const p = await addPhoto(who, area.id, r.id, new Uint8Array(await foto.arrayBuffer()));
			if (!p.ok) fotoFehler = p.errors.photo ?? '';
		}
		const ziel = resolve('/(app)/bereich/[slug]/teile/[id]', { slug: params.slug, id: r.id });
		redirect(303, `${ziel}?neu=1${fotoFehler ? '&foto=fehler' : ''}`);
	}
};
