import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { cleanLabel, validLookup } from '#lib/lager.ts';
import { openProjects } from '#lib/server/projektzuordnung.ts';
import { addPhoto, createItem, formContext } from '#lib/server/teile.ts';
import { formEcho, formErrors, readItemForm } from '#lib/server/teile-form.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Schnellerfassung eines Teils (Spec Kap. 6.1); Bearbeiten und Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	const [ctx, projekte] = await Promise.all([
		formContext(who.personId, area.id),
		openProjects(who.personId)
	]);
	const sp = url.searchParams;
	const art = (sp.get('art') ?? '').slice(0, 40);
	// „Erfassen und nächstes“: Ort, Schlagworte und Projekte des vorigen Teils übernehmen
	const ort = cleanLabel((sp.get('ort') ?? '').slice(0, 80), 40);
	// doppelte entfernen (Schlüssel in der Anzeige müssen eindeutig sein)
	const tags = [...new Set(sp.getAll('tag'))]
		.slice(0, 20)
		.filter((t) => ctx.tags.some((x) => x.id === t));
	const projekt = [...new Set(sp.getAll('projekt'))]
		.slice(0, 20)
		.filter((id) => projekte.some((x) => x.id === id));
	const erfasst = (sp.get('erfasst') ?? '').slice(0, 20);
	// nur eine Kennung (Buchstaben, Ziffern, Bindestrich), kein beliebiger Text in der Meldung
	const kennungOk = /^[\p{L}\p{N}][\p{L}\p{N}-]{0,19}$/u.test(erfasst) && validLookup(erfasst);
	return {
		ctx,
		projekte,
		art: ctx.types.some((t) => t.id === art) ? art : (ctx.types[0]?.id ?? ''),
		vorher: {
			...(ort ? { ort } : {}),
			...(tags.length ? { tags } : {}),
			...(projekt.length ? { projekte: projekt } : {})
		},
		erfasst: kennungOk ? erfasst : ''
	};
};

export const actions: Actions = {
	default: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const f = await readForm(request);
		const typeId = formText(f, 'art', 40);
		const input = readItemForm(f);
		const r = await createItem(who, area.id, typeId, formText(f, 'kennung', 40), input);
		if (!r.ok) return fail(400, { werte: formEcho(f), fehler: formErrors(r.errors) });
		const foto = f.get('foto');
		let fotoFehler = '';
		if (foto instanceof File && foto.size > 0) {
			const p = await addPhoto(who, area.id, r.id, new Uint8Array(await foto.arrayBuffer()));
			if (!p.ok) fotoFehler = p.errors.photo ?? '';
		}
		if (f.get('weiter') === '1' && !fotoFehler) {
			// gleich das nächste: Art, Ort, Schlagworte und Projekte bleiben
			const q = new URLSearchParams({ art: typeId, erfasst: r.code });
			if (input.place) q.set('ort', input.place);
			for (const t of input.tagIds) q.append('tag', t);
			for (const t of input.projectIds ?? []) q.append('projekt', t);
			redirect(303, `${resolve('/(app)/bereich/[slug]/teile/neu', { slug: params.slug })}?${q}`);
		}
		const ziel = resolve('/(app)/bereich/[slug]/teile/[id]', { slug: params.slug, id: r.id });
		redirect(303, `${ziel}?neu=1${fotoFehler ? '&foto=fehler' : ''}`);
	}
};
