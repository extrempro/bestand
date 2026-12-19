import { merkmalAendern, merkmalNeu } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions } from './$types';

/** Merkmale (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	merkmal_neu: merkmalNeu,
	merkmal_aendern: merkmalAendern
};
