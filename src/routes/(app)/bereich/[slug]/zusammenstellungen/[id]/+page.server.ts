import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	addMembers,
	dissolveGroup,
	getGroup,
	moveMember,
	removeMember,
	renameGroup
} from '#lib/server/zusammenstellungen.ts';
import { splitCodes } from '#lib/transporte.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const gruppe = await getGroup(who.personId, area.id, params.id);
	if (!gruppe) error(404, 'Nicht gefunden.');
	return { gruppe };
};

/** Vor jeder Aktion: Rolle prüfen, dann Zusammenstellung im Bereich, sonst 404. */
async function guard(locals: App.Locals, slug: string, id: string, ip: string) {
	const ctx = await areaFor(locals, slug, 'bearbeiten', ip);
	if (!(await getGroup(ctx.who.personId, ctx.area.id, id))) error(404, 'Nicht gefunden.');
	return ctx;
}
const nein = (r: { message: string }) => fail(400, { errors: { form: r.message } });

export const actions: Actions = {
	hinzufuegen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const kennungen = formText(await readForm(request), 'kennungen', 3000);
		const r = await addMembers(who, area.id, params.id, splitCodes(kennungen));
		if (!r.ok) return fail(400, { kennungen, errors: { kennungen: r.message } });
		return { message: r.added ? `${r.added} hinzugefügt.` : 'Steht schon in der Liste.' };
	},
	entfernen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const teil = formText(await readForm(request), 'teil', 40);
		const r = await removeMember(who, area.id, params.id, teil);
		return r.ok ? { message: 'Entfernt.' } : nein(r);
	},
	schieben: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const f = await readForm(request);
		const r = await moveMember(
			who,
			area.id,
			params.id,
			formText(f, 'teil', 40),
			formText(f, 'richtung', 10)
		);
		if (!r.ok) return nein(r);
		return r.changed ? { message: 'Reihenfolge geändert.' } : {};
	},
	umbenennen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const name = formText(await readForm(request), 'name', 200);
		const r = await renameGroup(who, area.id, params.id, name);
		if (!r.ok) return fail(400, { name, errors: { name: r.message } });
		return { message: 'Gespeichert.' };
	},
	aufloesen: async ({ locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const r = await dissolveGroup(who, area.id, params.id);
		if (!r.ok) return nein(r);
		redirect(303, resolve('/(app)/bereich/[slug]/zusammenstellungen', { slug: params.slug }));
	}
};
