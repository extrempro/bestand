import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { readForm } from '#lib/server/form.ts';
import { rollenUebernehmen, umstiegVorschau } from '#lib/server/umstieg.ts';
import { deleteMapping, listMappings } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

/** Umstieg von Gruppen (seit 0.61.0): Zuordnungen nur noch ansehen, entfernen, übernehmen. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const [mappings, vorschau] = await Promise.all([listMappings(), umstiegVorschau()]);
	return { mappings, vorschau };
};

export const actions: Actions = {
	uebernehmen: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const r = await rollenUebernehmen({ personId: p.personId, ip: getClientAddress() });
		if (!r) return fail(409, { fehler: 'Es gibt nichts mehr zu übernehmen.' });
		return {
			meldung: `Übernommen: ${r.rollen} Rollen sind jetzt in der App vergeben, ${r.zuordnungen} Zuordnungen entfernt.`
		};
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
