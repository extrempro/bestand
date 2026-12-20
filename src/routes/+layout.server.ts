import { appName } from '#lib/server/marke.ts';
import type { LayoutServerLoad } from './$types';

/** Name der Anwendung für Seitentitel, Kopf und Anmeldeseite (seit 0.58.0); wirft nie. */
export const load: LayoutServerLoad = async () => ({ appName: await appName() });
