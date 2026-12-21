import { resolve } from '$app/paths';
import type { EinstSeite } from '#lib/einstellungen.ts';

/** Adresse einer Unterseite der Einstellungen (feste Routen, damit resolve() sie prüft) */
export function einstUrl(s: EinstSeite, slug: string): string {
	switch (s) {
		case 'arten':
			return resolve('/(app)/bereich/[slug]/einstellungen/arten', { slug });
		case 'merkmale':
			return resolve('/(app)/bereich/[slug]/einstellungen/merkmale', { slug });
		case 'schlagworte':
			return resolve('/(app)/bereich/[slug]/einstellungen/schlagworte', { slug });
		case 'pruefstatus':
			return resolve('/(app)/bereich/[slug]/einstellungen/pruefstatus', { slug });
		case 'orte':
			return resolve('/(app)/bereich/[slug]/einstellungen/orte', { slug });
		case 'belege':
			return resolve('/(app)/bereich/[slug]/einstellungen/belege', { slug });
		case 'bezeichnungen':
			return resolve('/(app)/bereich/[slug]/einstellungen/bezeichnungen', { slug });
		case 'personen':
			return resolve('/(app)/bereich/[slug]/einstellungen/personen', { slug });
	}
}
