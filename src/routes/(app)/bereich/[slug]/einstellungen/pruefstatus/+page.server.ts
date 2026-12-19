import { katalogAendern, katalogNeu } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions } from './$types';

/** Katalog „check“ (seit 0.55.0 eigene Seite); Daten und Rechte im Layout, Aktionen prüfen selbst. */
export const actions: Actions = {
	neu: katalogNeu('check'),
	aendern: katalogAendern('check')
};
