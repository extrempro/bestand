import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { createArea, listAreas } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { areas: await listAreas() };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await request.formData();
		const name = String(form.get('name') ?? '').slice(0, 100);
		const slug = String(form.get('slug') ?? '').slice(0, 100);
		const result = await createArea(
			{ name, slug },
			{ personId: p.personId, ip: getClientAddress() }
		);
		if (!result.ok) return fail(400, { name, slug, errors: result.errors });
		return { angelegt: name.trim() };
	}
};
