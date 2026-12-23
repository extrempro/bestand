import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { MAX_POSITIONS, positions } from '#lib/server/belege.ts';
import {
	deleteList,
	getList,
	listPhotos,
	ownerName,
	removeEntry,
	updateList
} from '#lib/server/merklisten.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eine Merkliste: sehen alle Rollen des Bereichs, wenn geteilt; ändern nur die Besitzerin. */
export const load: PageServerLoad = async ({ locals, params, parent, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'merken');
	const l = await getList(who.personId, area.id, params.id);
	if (!l) error(404, 'Nicht gefunden.');
	const { ownerId, updatedAt, ...rest } = l;
	const { may, features } = await parent();
	// Vorschau für Belege (Bearbeiten, Bereichsverwaltung): was auf der Warenliste fehlt
	const zoll =
		may.bearbeiten && features.customs
			? await positions(who.personId, area.id, l, 'warenliste')
			: null;
	const mitFotos = url.searchParams.get('fotos') === '1';
	const fotos = mitFotos
		? await listPhotos(
				who.personId,
				area.id,
				l.entries.filter((e) => e.kind === 'teil').map((e) => e.targetId)
			)
		: null;
	return {
		mitFotos,
		fotos: fotos ? Object.fromEntries(fotos) : {},
		belege: may.bearbeiten,
		liste: { ...rest, updatedAt: updatedAt.toISOString() },
		owner: l.mine ? null : await ownerName(ownerId),
		zoll: zoll
			? {
					positionen: zoll.positions.length,
					fehlend: zoll.missing,
					mengen: zoll.skippedStock,
					max: MAX_POSITIONS
				}
			: null,
		heute: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
	};
};

async function mine(locals: App.Locals, slug: string, id: string, ip: string) {
	const { area, who } = await areaFor(locals, slug, 'merken', ip);
	const l = await getList(who.personId, area.id, id);
	if (!l) error(404, 'Nicht gefunden.');
	if (!l.mine) error(403, 'Nur die Besitzerin bzw. der Besitzer ändert die Liste.');
	return { area, who };
}

export const actions: Actions = {
	umbenennen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await mine(locals, params.slug, params.id, getClientAddress());
		const name = formText(await readForm(request), 'name', 200);
		const r = await updateList(who, area.id, params.id, { name });
		if (!r.ok) return fail(400, { name, errors: { name: r.message } });
		return { message: 'Gespeichert.' };
	},
	teilen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await mine(locals, params.slug, params.id, getClientAddress());
		const shared = formText(await readForm(request), 'geteilt', 1) === '1';
		await updateList(who, area.id, params.id, { shared });
		return { message: shared ? 'Geteilt mit allen im Bereich.' : 'Nur noch für dich sichtbar.' };
	},
	entfernen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await mine(locals, params.slug, params.id, getClientAddress());
		const entry = formText(await readForm(request), 'eintrag', 40);
		if (!(await removeEntry(who, area.id, params.id, entry)))
			return fail(404, { message: 'Eintrag nicht gefunden.' });
		return { message: 'Entfernt.' };
	},
	loeschen: async ({ locals, params, getClientAddress }) => {
		const { area, who } = await mine(locals, params.slug, params.id, getClientAddress());
		await deleteList(who, area.id, params.id);
		redirect(303, resolve('/(app)/bereich/[slug]/merklisten', { slug: params.slug }));
	}
};
