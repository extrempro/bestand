import { featuresOf } from '#lib/bereich.ts';
import { rolesAllow, ROLE_LABELS } from '#lib/roles.ts';
import { areaFor } from '#lib/server/bereich.ts';
import type { LayoutServerLoad } from './$types';

/** Bereich für alle Seiten darunter; ohne Rolle im Bereich 404. */
export const load: LayoutServerLoad = async ({ params, locals }) => {
	const { area } = await areaFor(locals, params.slug, 'lesen');
	const roles = locals.principal!.roles.get(area.id);
	return {
		area,
		features: featuresOf(area.profiles),
		roles: [...(roles ?? [])].map((r) => ROLE_LABELS[r]),
		may: {
			einrichten: rolesAllow(roles, 'einrichten'),
			bearbeiten: rolesAllow(roles, 'bearbeiten'),
			lagern: rolesAllow(roles, 'lagern'),
			transport: rolesAllow(roles, 'transport'),
			werkstatt: rolesAllow(roles, 'werkstatt')
		}
	};
};
