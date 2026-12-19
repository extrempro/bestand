import { artAendern, artNeu } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions } from './$types';

/** Arten (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	art_neu: artNeu,
	art_aendern: artAendern
};
