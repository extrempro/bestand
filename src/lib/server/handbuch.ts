import { begriffe as standardBegriffe } from '#lib/begriffe.ts';
import { featuresOf } from '#lib/bereich.ts';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { visibleAreas } from '#lib/server/areas.ts';
import { loadBegriffe, loadProjektBegriff } from '#lib/server/begriffe.ts';

/**
 * Daten fürs Handbuch (Startseite und Kapitel): Rollen im gewählten Bereich und dessen Begriffe.
 * Bereich nur aus den sichtbaren (RLS); ohne Bereich neutrale Begriffe.
 */
export async function handbuchDaten(locals: App.Locals, url: URL) {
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
}
