import { begriffe, kennfarbe, nurVerwaltung } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = nurVerwaltung;

/** Begriffe und Kennfarbe des Bereichs (seit 0.55.0 eigene Seite). */
export const actions: Actions = { begriffe, kennfarbe };
