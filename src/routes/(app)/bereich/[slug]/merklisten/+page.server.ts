import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText, requireCarriers } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	addEntry,
	createList,
	listLimiter,
	listLists,
	type EntryKind
} from '#lib/server/merklisten.ts';
import type { Actions, PageServerLoad } from './$types';

/** Merklisten (Spec Kap. 6.9): jede Rolle des Bereichs, eigene und geteilte Listen. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'merken');
	const l = await listLists(who.personId, area.id);
	return {
		mine: l.mine.map((x) => ({ ...x, updatedAt: x.updatedAt.toISOString() })),
		shared: l.shared.map((x) => ({ ...x, updatedAt: x.updatedAt.toISOString() }))
	};
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'merken', getClientAddress());
		const name = formText(await readForm(request), 'name', 200);
		if (listLimiter.acquire(who.personId) > 0)
			return fail(429, {
				name,
				errors: { name: 'Zu viele Änderungen. Bitte später noch einmal.' }
			});
		const r = await createList(who, area.id, name);
		if (!r.ok) return fail(400, { name, errors: { name: r.message } });
		redirect(
			303,
			resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug: params.slug, id: r.id })
		);
	},
	/** Merken von der Seite eines Teils, Trägers oder Mengenartikels */
	merken: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'merken', getClientAddress());
		if (listLimiter.acquire(who.personId) > 0)
			return fail(429, { message: 'Zu viele Änderungen. Bitte später noch einmal.' });
		const f = await readForm(request);
		const kind = formText(f, 'art', 10) as EntryKind;
		if (kind === 'traeger') requireCarriers(area);
		const r = await addEntry(who, area.id, {
			kind,
			targetId: formText(f, 'ziel', 40),
			listId: formText(f, 'liste', 40)
		});
		if (!r.ok) return fail(400, { message: r.message });
		return {
			listId: r.listId,
			message: r.added ? `Gemerkt in „${r.listName}“.` : `Steht schon in „${r.listName}“.`
		};
	}
};
