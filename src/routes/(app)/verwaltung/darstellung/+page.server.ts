import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { loadAkzent, saveAkzent } from '#lib/server/marke.ts';
import type { Actions, PageServerLoad } from './$types';

/** Akzentfarbe für die ganze App; nur System-Admins. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { akzent: (await loadAkzent()) ?? '' };
};

export const actions: Actions = {
	akzent: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const zuruecksetzen = formText(form, 'zuruecksetzen', 1) === '1';
		const farbe = zuruecksetzen ? '' : formText(form, 'farbe', 20);
		const r = await saveAkzent({ personId: p.personId, ip: getClientAddress() }, farbe);
		if (!r.ok) return fail(400, { farbe, fehler: r.message, vorschlag: r.vorschlag ?? null });
		return { meldung: zuruecksetzen ? 'Zurückgesetzt auf das neutrale Blau.' : 'Gespeichert.' };
	}
};
