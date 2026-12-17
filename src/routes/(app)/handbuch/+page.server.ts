import { begriffe as standardBegriffe } from '#lib/begriffe.ts';
import { featuresOf } from '#lib/bereich.ts';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { visibleAreas } from '#lib/server/areas.ts';
import { loadBegriffe, loadProjektBegriff } from '#lib/server/begriffe.ts';
import type { PageServerLoad } from './$types';

/**
 * Handbuch: Kapitel für die eigenen Rollen im gewählten Bereich, in dessen Begriffen.
 * Bereich nur aus den sichtbaren (RLS); ohne Bereich neutrale Begriffe.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const p = requirePrincipal(locals);
	const areas = await visibleAreas(p.personId);
	const slug = url.searchParams.get('bereich');
	const area = areas.find((a) => a.slug === slug) ?? areas[0] ?? null;
	const begriffe = area
		? await loadBegriffe(p.personId, area.id)
		: standardBegriffe(null, await loadProjektBegriff());
	return {
		bereiche: areas.map((a) => ({ slug: a.slug, name: a.name })),
		bereich: area ? { slug: area.slug, name: area.name } : null,
		rollen: area ? [...(p.roles.get(area.id) ?? [])] : [],
		admin: p.systemAdmin,
		funktionen: area ? featuresOf(area.profiles) : null,
		handbuchBegriffe: begriffe
	};
};
