import { katalogAendern, katalogNeu, nurVerwaltung } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = nurVerwaltung;

/** Katalog „place“ (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	neu: katalogNeu('place'),
	aendern: katalogAendern('place')
};
