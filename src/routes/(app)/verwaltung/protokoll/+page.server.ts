import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { filterAus, protokoll, ZEITRAEUME } from '#lib/server/protokoll.ts';
import { listAreas } from '#lib/server/verwaltung.ts';
import { textVon } from '#lib/protokoll.ts';
import type { PageServerLoad } from './$types';

/**
 * Protokoll (seit 0.64.0 in Klartext): Filter nach Art, Zeitraum, Bereich und Suche, je
 * Seite 50, Details aufklappbar. Nur System-Admins; kein Export.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	requireSystemAdmin(locals);
	const f = filterAus(url.searchParams);
	const [r, bereiche] = await Promise.all([protokoll(f), listAreas()]);
	return {
		filter: f,
		zeitraeume: ZEITRAEUME,
		bereiche: bereiche.map((b) => ({ id: b.id, name: b.name })),
		proArt: r.proArt,
		gesamt: r.gesamt,
		weitere: r.weitere,
		eintraege: r.zeilen.map((z) => ({
			id: z.id,
			at: z.at.toISOString(),
			art: z.art,
			action: z.action,
			text: textVon(z.action, z.details, z.ziel),
			// ohne Anmeldung (Fehlversuch): die eingegebene Mail, wenn es eine war
			wer: z.wer ?? (typeof z.details?.mail === 'string' ? z.details.mail : null),
			werId: z.werId,
			zielId: z.zielId,
			bereich: z.bereich,
			details: z.details ? JSON.stringify(z.details, null, 1) : null,
			ipPrefix: z.ipPrefix
		}))
	};
};
