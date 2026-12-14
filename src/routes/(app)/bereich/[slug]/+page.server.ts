import { error } from '@sveltejs/kit';
import { requireArea } from '#lib/server/auth/access.ts';
import { visibleAreaBySlug } from '#lib/server/areas.ts';
import { ROLE_LABELS } from '#lib/roles.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const personId = locals.principal?.personId;
	// Ohne Rolle findet die Datenbank den Bereich nicht (RLS): 404 statt 403
	const area = personId ? await visibleAreaBySlug(personId, params.slug) : null;
	if (!area) error(404, 'Nicht gefunden.');
	const principal = requireArea(locals, area.id, 'lesen');
	const roles = [...(principal.roles.get(area.id) ?? [])].map((r) => ROLE_LABELS[r]);
	return { area, roles };
};
