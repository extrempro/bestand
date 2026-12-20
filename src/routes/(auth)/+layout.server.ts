import paket from '../../../package.json';
import { aktuellesLogo, anmeldeTexte } from '#lib/server/marke.ts';
import type { LayoutServerLoad } from './$types';

/**
 * Anmeldung und Notfallzugang (seit 0.56.0 mit Branding): Texte und Logo der Marke, die
 * App-Version. Alles ohne Anmeldung sichtbar, deshalb nur öffentliche Angaben.
 */
export const load: LayoutServerLoad = async () => {
	const [anmeldung, logo] = await Promise.all([anmeldeTexte(), aktuellesLogo()]);
	return {
		anmeldung,
		logo: logo ? { breite: logo.breite, hoehe: logo.hoehe, v: logo.sha.slice(0, 12) } : null,
		version: paket.version
	};
};
