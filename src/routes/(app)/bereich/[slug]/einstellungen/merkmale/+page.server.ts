import {
	merkmalAendern,
	merkmalNeu,
	merkmalSchieben,
	nurVerwaltung
} from '#lib/server/einstellungen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = nurVerwaltung;

/** Merkmale (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	merkmal_neu: merkmalNeu,
	merkmal_aendern: merkmalAendern,
	merkmal_schieben: merkmalSchieben
};
