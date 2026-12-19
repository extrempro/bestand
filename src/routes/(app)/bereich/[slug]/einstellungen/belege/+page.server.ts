import { absender, werkstatt, nurVerwaltung } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = nurVerwaltung;

/** Absender der Belege und Postfach der Werkstatt (seit 0.55.0 eigene Seite). */
export const actions: Actions = { absender, werkstatt };
