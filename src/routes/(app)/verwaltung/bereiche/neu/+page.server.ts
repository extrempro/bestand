import { fail, redirect } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { readForm } from '#lib/server/form.ts';
import { createArea } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const name = String(form.get('name') ?? '').slice(0, 100);
		const slug = String(form.get('slug') ?? '').slice(0, 100);
		const result = await createArea(
			{ name, slug },
			{ personId: p.personId, ip: getClientAddress() }
		);
		if (!result.ok) return fail(400, { name, slug, errors: result.errors });
		// weiter zum neuen Bereich: Profile festlegen
		redirect(303, `/verwaltung/bereiche/${result.id}?neu=1`);
	}
};
