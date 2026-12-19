import { begriffe, kennfarbe } from '#lib/server/einstellungen-aktionen.ts';
import type { Actions } from './$types';

/** Begriffe und Kennfarbe des Bereichs (seit 0.55.0 eigene Seite). */
export const actions: Actions = { begriffe, kennfarbe };
