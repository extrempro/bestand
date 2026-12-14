import { redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import {
	deleteSessionCookie,
	invalidateSession,
	SESSION_COOKIE
} from '#lib/server/auth/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ cookies, locals, getClientAddress }) => {
		const token = cookies.get(SESSION_COOKIE);
		if (token) await invalidateSession(token);
		deleteSessionCookie(cookies);
		if (locals.person) {
			await audit({
				category: 'security',
				action: 'logout',
				actorId: locals.person.id,
				ip: getClientAddress()
			});
		}
		redirect(303, '/anmelden');
	}
};
