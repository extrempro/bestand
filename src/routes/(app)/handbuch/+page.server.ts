import { handbuchDaten } from '#lib/server/handbuch.ts';
import type { PageServerLoad } from './$types';

/** Startseite des Handbuchs: Suche, „Für dich wichtig“ und alle Kapitel als Liste (seit 0.59.0). */
export const load: PageServerLoad = async ({ locals, url }) => handbuchDaten(locals, url);
