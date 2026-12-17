import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { createArea, listAreas, updateArea } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { areas: await listAreas() };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const name = String(form.get('name') ?? '').slice(0, 100);
		const slug = String(form.get('slug') ?? '').slice(0, 100);
		const result = await createArea(
			{ name, slug },
			{ personId: p.personId, ip: getClientAddress() }
		);
		if (!result.ok) return fail(400, { name, slug, errors: result.errors });
		return { angelegt: name.trim(), meldung: `Bereich „${name.trim()}“ angelegt.` };
	},
	aendern: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const id = String(form.get('id') ?? '').slice(0, 40);
		const result = await updateArea(
			id,
			{
				name: String(form.get('name') ?? '').slice(0, 100),
				profiles: form
					.getAll('profil')
					.map((v) => String(v).slice(0, 20))
					.slice(0, 10),
				active: form.get('aktiv') === '1'
			},
			{ personId: p.personId, ip: getClientAddress() }
		);
		if (!result.ok)
			return fail(400, {
				aendernId: id,
				fehler: Object.values(result.errors).join(' ')
			});
		return { geaendert: id, meldung: 'Bereich gespeichert.' };
	}
};
