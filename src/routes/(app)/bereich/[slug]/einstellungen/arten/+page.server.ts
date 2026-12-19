import { artAendern, artNeu, nurVerwaltung } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = nurVerwaltung;

/** Arten (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	art_neu: artNeu,
	art_aendern: artAendern
};
