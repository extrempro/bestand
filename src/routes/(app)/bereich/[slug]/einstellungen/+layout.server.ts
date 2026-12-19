import { loadEinstellungen } from '#lib/server/einstellungen-aktionen.ts';
import type { LayoutServerLoad } from './$types';

/** Einstellungen des Bereichs (seit 0.55.0 Übersicht mit Unterseiten): nur Bereichsverwaltung. */
export const load: LayoutServerLoad = async ({ locals, params }) => ({
	einst: await loadEinstellungen({ locals, params })
});
