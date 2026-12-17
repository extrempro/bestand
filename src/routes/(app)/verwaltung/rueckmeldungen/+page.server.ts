import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	deleteFeedback,
	KEEP_DONE_DAYS,
	LIST_LIMIT,
	listFeedback,
	setDone
} from '#lib/server/rueckmeldung.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { liste: await listFeedback(), keepDays: KEEP_DONE_DAYS, limit: LIST_LIMIT };
};

export const actions: Actions = {
	erledigt: async ({ request, locals }) => {
		requireSystemAdmin(locals);
		const f = await readForm(request);
		if (!(await setDone(formText(f, 'id', 40), true)))
			return fail(404, { fehler: 'Diese Rückmeldung gibt es nicht mehr.' });
		return { meldung: 'Als erledigt markiert.' };
	},
	offen: async ({ request, locals }) => {
		requireSystemAdmin(locals);
		const f = await readForm(request);
		if (!(await setDone(formText(f, 'id', 40), false)))
			return fail(404, { fehler: 'Diese Rückmeldung gibt es nicht mehr.' });
		return { meldung: 'Wieder offen.' };
	},
	loeschen: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const f = await readForm(request);
		const ok = await deleteFeedback(formText(f, 'id', 40), {
			personId: p.personId,
			ip: getClientAddress()
		});
		if (!ok) return fail(404, { fehler: 'Diese Rückmeldung gibt es nicht mehr.' });
		return { meldung: 'Rückmeldung gelöscht.' };
	}
};
