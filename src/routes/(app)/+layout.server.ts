import { requirePrincipal } from '#lib/server/auth/access.ts';
import { visibleAreas } from '#lib/server/areas.ts';
import { unreadCount } from '#lib/server/benachrichtigungen.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const principal = requirePrincipal(locals);
	return {
		person: { displayName: locals.person?.displayName ?? '' },
		systemAdmin: principal.systemAdmin,
		notfall: locals.session?.authMethod === 'local',
		areas: await visibleAreas(principal.personId),
		ungelesen: await unreadCount(principal.personId)
	};
};
