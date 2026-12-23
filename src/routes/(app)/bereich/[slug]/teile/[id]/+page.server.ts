import { mayInArea } from '#lib/server/auth/access.ts';
import { error, fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { myLists } from '#lib/server/merklisten.ts';
import { listRepairs } from '#lib/server/aenderungen.ts';
import { openProjects } from '#lib/server/projektzuordnung.ts';
import { addPhoto, formContext, getItem, removePhoto, updateItem } from '#lib/server/teile.ts';
import { formEcho, formErrors, readItemForm } from '#lib/server/teile-form.ts';
import { isUuid } from '#lib/server/lager.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'lesen');
	if (!isUuid(params.id)) error(404, 'Nicht gefunden.');
	// Gäste: kein Ort, kein Verlauf, keine Änderungsscheine (seit 0.66.0; die Datenbank sperrt sie auch)
	const einsehen = mayInArea(locals.principal, area.id, 'einsehen');
	const [it, ctx, merklisten, aenderungen, offene] = await Promise.all([
		getItem(who.personId, area.id, params.id),
		formContext(who.personId, area.id),
		mayInArea(locals.principal, area.id, 'merken') ? myLists(who.personId, area.id) : [],
		einsehen ? listRepairs(who.personId, area.id, { itemId: params.id }) : [],
		mayInArea(locals.principal, area.id, 'bearbeiten') ? openProjects(who.personId) : []
	]);
	if (!it) error(404, 'Nicht gefunden.');
	const teil = einsehen
		? it
		: {
				...it,
				// Wert und Änderungsdatum auch nicht (verrät, wann zuletzt bewegt; seit 0.66.2)
				item: {
					...it.item,
					carrierId: null,
					slotId: null,
					valueCents: null,
					updatedAt: it.item.createdAt
				},
				carrierCode: null,
				carrierType: null,
				carrierSlotId: null,
				carrierSlot: null,
				slotLabel: null,
				slotParent: null,
				slotParentId: null,
				events: [],
				projects: [],
				group: null
			};
	return {
		teil,
		ctx,
		// zur Wahl: offene, dazu die schon zugeordneten (auch beendete)
		projekte: [
			...teil.projects,
			...offene.filter((p) => !teil.projects.some((x) => x.id === p.id))
		],
		merklisten,
		aenderungen: aenderungen.map((r) => ({ id: r.id, number: r.number, status: r.status })),
		neu: url.searchParams.get('neu') === '1',
		fotoFehler: url.searchParams.get('foto') === 'fehler'
	};
};

/** Vor jeder Aktion: Teil im Bereich, sonst 404 (auch für fremde IDs). */
async function guard(locals: App.Locals, slug: string, id: string, ip: string) {
	const ctx = await areaFor(locals, slug, 'bearbeiten', ip);
	if (!isUuid(id) || !(await getItem(ctx.who.personId, ctx.area.id, id)))
		error(404, 'Nicht gefunden.');
	return ctx;
}

export const actions: Actions = {
	aendern: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const f = await readForm(request);
		const r = await updateItem(who, area.id, params.id, readItemForm(f));
		if (!r.ok)
			return fail(400, { bereich: 'aendern', werte: formEcho(f), fehler: formErrors(r.errors) });
		return { bereich: 'aendern', meldung: 'Gespeichert.' };
	},
	foto: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const f = await readForm(request);
		const foto = f.get('foto');
		if (!(foto instanceof File) || foto.size === 0) {
			return fail(400, { bereich: 'foto', fehler: { foto: 'Bitte ein Foto wählen.' } });
		}
		const r = await addPhoto(who, area.id, params.id, new Uint8Array(await foto.arrayBuffer()));
		if (!r.ok) return fail(400, { bereich: 'foto', fehler: formErrors(r.errors) });
		return { bereich: 'foto', meldung: 'Foto hochgeladen; es wird gleich angezeigt.' };
	},
	foto_entfernen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await guard(locals, params.slug, params.id, getClientAddress());
		const f = await readForm(request);
		const r = await removePhoto(who, area.id, params.id, formText(f, 'datei', 40));
		if (!r.ok) return fail(400, { bereich: 'foto', fehler: formErrors(r.errors) });
		return { bereich: 'foto', meldung: 'Foto entfernt.' };
	}
};
