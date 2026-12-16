import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { saveProjektBegriff } from '#lib/server/begriffe.ts';
import { readForm } from '#lib/server/form.ts';
import type { Actions, PageServerLoad } from './$types';

/** Begriffe für alle Bereiche (zurzeit: Projekt); nur System-Admins. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return {};
};

export const actions: Actions = {
	projekt: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const r = await saveProjektBegriff(
			{ personId: p.personId, ip: getClientAddress() },
			await readForm(request)
		);
		if (!r.ok) return fail(400, { fehler: r.errors.projekt ?? r.message ?? 'Bitte prüfen.' });
		return { meldung: 'Gespeichert.' };
	}
};
