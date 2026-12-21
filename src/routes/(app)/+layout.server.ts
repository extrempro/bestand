import { begriffe } from '#lib/begriffe.ts';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { loadProjektBegriff } from '#lib/server/begriffe.ts';
import { visibleAreas } from '#lib/server/areas.ts';
import { AREA_ROLES } from '#lib/roles.ts';
import { unreadCount } from '#lib/server/benachrichtigungen.ts';
import { aktuellesLogo } from '#lib/server/marke.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const principal = requirePrincipal(locals);
	return {
		person: {
			displayName: locals.person?.displayName ?? '',
			appearance: locals.person?.appearance ?? 'auto'
		},
		// Führung beim ersten Anmelden; nicht im Notfallzugang
		fuehrungStarten:
			!!locals.person && !locals.person.guided && locals.session?.authMethod !== 'local',
		systemAdmin: principal.systemAdmin,
		notfall: locals.session?.authMethod === 'local',
		gast: locals.session?.authMethod === 'gast',
		// je Bereich die eigenen Rollen (für den Bereichsschalter im Kopf)
		areas: (await visibleAreas(principal.personId)).map((a) => ({
			...a,
			rollen: AREA_ROLES.filter((r) => principal.roles.get(a.id)?.has(r))
		})),
		ungelesen: await unreadCount(principal.personId),
		// eigenes Logo im Kopf (sonst die Bildmarke)
		logo: await aktuellesLogo(),
		// außerhalb eines Bereichs: neutrale Begriffe, Projekt aus der Verwaltung
		begriffe: begriffe(null, await loadProjektBegriff())
	};
};
