import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { umstiegOffen } from '#lib/server/umstieg.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	return { umstiegOffen: await umstiegOffen() };
};
