import { absender, werkstatt } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions } from './$types';

/** Absender der Belege und Postfach der Werkstatt (seit 0.55.0 eigene Seite). */
export const actions: Actions = { absender, werkstatt };
