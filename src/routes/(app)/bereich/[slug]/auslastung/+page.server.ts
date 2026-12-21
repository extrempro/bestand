import { redirect } from '@sveltejs/kit';
import { areaFor } from '#lib/server/bereich.ts';
import type { PageServerLoad } from './$types';

/**
 * Die Seite „Auslastung“ ist seit 0.45.0 Teil der Lager-Übersicht (Kennzahlen, Lagerorte,
 * Träger nach Typ). Alte Lesezeichen leiten dorthin weiter; Rechte und Profil prüft areaFor
 * wie bisher (ohne Profil „Träger“ 404).
 */
export const load: PageServerLoad = async ({ params, locals }) => {
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	// wie die übrigen Weiterleitungen auf dem Server: fester Pfad, Ziel aus der Datenbank
	redirect(308, `/bereich/${area.slug}/lager#typen-titel`);
};
