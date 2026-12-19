import { nurVerwaltung } from '#lib/server/einstellungen-aktionen.ts';
import type { PageServerLoad } from './$types';

/** Übersicht; Daten im Layout, Rechte zusätzlich hier geprüft. */
export const load: PageServerLoad = nurVerwaltung;
