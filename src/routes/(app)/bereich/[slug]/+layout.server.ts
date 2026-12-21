import { featuresOf } from '#lib/bereich.ts';
import { rolesAllow, ROLE_LABELS } from '#lib/roles.ts';
import { countOpenRepairs } from '#lib/server/aenderungen.ts';
import { loadBegriffe } from '#lib/server/begriffe.ts';
import { areaFor } from '#lib/server/bereich.ts';
import { countTodayOrders } from '#lib/server/stapler.ts';
import type { LayoutServerLoad } from './$types';

/** Bereich für alle Seiten darunter; ohne Rolle im Bereich 404. */
export const load: LayoutServerLoad = async ({ params, locals }) => {
	const { area } = await areaFor(locals, params.slug, 'lesen');
	const roles = locals.principal!.roles.get(area.id);
	const features = featuresOf(area.profiles);
	const transport = rolesAllow(roles, 'transport');
	const personId = locals.principal!.personId;
	// Zähler in der Navigation: offene Änderungsscheine, heutige Stapler-Aufträge
	const [aenderungen, stapler, begriffe] = await Promise.all([
		countOpenRepairs(personId, area.id),
		transport && features.transports ? countTodayOrders(personId, area.id) : 0,
		loadBegriffe(personId, area.id)
	]);
	return {
		zaehler: { aenderungen, stapler },
		begriffe,
		area,
		features,
		roles: [...(roles ?? [])].map((r) => ROLE_LABELS[r]),
		may: {
			einrichten: rolesAllow(roles, 'einrichten'),
			bearbeiten: rolesAllow(roles, 'bearbeiten'),
			// mehr als Einzelteile sehen (Gäste nicht, seit 0.66.0)
			einsehen: rolesAllow(roles, 'einsehen'),
			lagern: rolesAllow(roles, 'lagern'),
			transport,
			werkstatt: rolesAllow(roles, 'werkstatt'),
			exportieren: rolesAllow(roles, 'exportieren'),
			merken: rolesAllow(roles, 'merken')
		}
	};
};
