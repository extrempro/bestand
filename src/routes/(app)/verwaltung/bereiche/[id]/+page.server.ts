import { error, fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { readForm } from '#lib/server/form.ts';
import { bereicheMitStand, updateArea } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Bereich bearbeiten: Name, Profile, aktiv (seit 0.63.0 eigene Seite). */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	requireSystemAdmin(locals);
	if (!UUID.test(params.id)) error(404, 'Nicht gefunden.');
	const area = (await bereicheMitStand()).find((a) => a.id === params.id);
	if (!area) error(404, 'Nicht gefunden.');
	return { area, neu: url.searchParams.get('neu') === '1' };
};

export const actions: Actions = {
	default: async ({ request, locals, params, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		if (!UUID.test(params.id)) error(404, 'Nicht gefunden.');
		const form = await readForm(request);
		const result = await updateArea(
			params.id,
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
		if (!result.ok) {
			// fremd → 404 wie beim Seitenaufruf
			if (!(await bereicheMitStand()).some((a) => a.id === params.id))
				error(404, 'Nicht gefunden.');
			return fail(400, { fehler: Object.values(result.errors).join(' ') });
		}
		return { meldung: 'Bereich gespeichert.' };
	}
};
