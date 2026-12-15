import type { Feature } from '../bereich.ts';

/**
 * Seiten, die nur mit einer Funktion des Bereichs erreichbar sind (Spec Kap.
 * 6.10). Der Hook setzt daraus `locals.feature`, `areaFor` antwortet ohne die
 * Funktion mit 404 – für Laden, Formular-Aktionen und Endpunkte gleich.
 */
const ROUTE_FEATURES: readonly [string, Feature][] = [
	['/(app)/bereich/[slug]/traeger', 'carriers'],
	['/(app)/bereich/[slug]/auslastung', 'carriers'],
	['/(app)/bereich/[slug]/transporte', 'transports'],
	['/(app)/bereich/[slug]/stapler', 'transports']
];

export function featureForRoute(routeId: string | null): Feature | null {
	if (!routeId) return null;
	for (const [prefix, feature] of ROUTE_FEATURES)
		if (routeId === prefix || routeId.startsWith(prefix + '/')) return feature;
	return null;
}

export const GATED_PREFIXES = ROUTE_FEATURES.map(([p]) => p);
