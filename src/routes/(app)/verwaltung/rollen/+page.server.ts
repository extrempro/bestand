import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { createMapping, deleteMapping, listAreas, listMappings } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const [areas, mappings] = await Promise.all([listAreas(), listMappings()]);
	return { areas, mappings };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const input = {
			groupId: String(form.get('groupId') ?? '').slice(0, 100),
			areaId: String(form.get('areaId') ?? '').slice(0, 100),
			role: String(form.get('role') ?? '').slice(0, 30)
		};
		const result = await createMapping(input, { personId: p.personId, ip: getClientAddress() });
		if (!result.ok) return fail(400, { ...input, errors: result.errors });
		return { meldung: 'Zuordnung angelegt. Sie gilt ab der nächsten Anmeldung.' };
	},
	entfernen: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const ok = await deleteMapping(String(form.get('id') ?? '').slice(0, 100), {
			personId: p.personId,
			ip: getClientAddress()
		});
		if (!ok) return fail(404, { fehler: 'Diese Zuordnung gibt es nicht mehr.' });
		return { meldung: 'Zuordnung entfernt. Die Rolle endet sofort.' };
	}
};
