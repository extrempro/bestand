import { error, redirect } from '@sveltejs/kit';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { formInt } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	listNotifications,
	markAllRead,
	openNotification
} from '#lib/server/benachrichtigungen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Benachrichtigungen (Spec Kap. 7); nur die Person selbst. */
export const load: PageServerLoad = async ({ locals }) => {
	const p = requirePrincipal(locals);
	return { liste: await listNotifications(p.personId) };
};

export const actions: Actions = {
	oeffnen: async ({ request, locals }) => {
		const p = requirePrincipal(locals);
		const f = await readForm(request);
		const link = await openNotification(p.personId, formInt(f, 'id'));
		if (!link) error(404, 'Nicht gefunden.');
		redirect(303, link);
	},
	gelesen: async ({ locals }) => {
		const p = requirePrincipal(locals);
		await markAllRead(p.personId);
		return { meldung: 'Alle als gelesen markiert.' };
	}
};
