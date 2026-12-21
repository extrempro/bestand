import { resolve } from '$app/paths';
import type { VerwSeite } from '#lib/verwaltung.ts';

/** Adresse einer Seite der Verwaltung (feste Routen, damit resolve() sie prüft) */
export function verwUrl(s: VerwSeite): string {
	switch (s) {
		case 'personen':
			return resolve('/(app)/verwaltung/personen');
		case 'protokoll':
			return resolve('/(app)/verwaltung/protokoll');
		case 'rollen':
			return resolve('/(app)/verwaltung/rollen');
		case 'bereiche':
			return resolve('/(app)/verwaltung/bereiche');
		case 'terminplan':
			return resolve('/(app)/verwaltung/terminplan');
		case 'darstellung':
			return resolve('/(app)/verwaltung/darstellung');
		case 'rueckmeldungen':
			return resolve('/(app)/verwaltung/rueckmeldungen');
		case 'betrieb':
			return resolve('/(app)/verwaltung/betrieb');
	}
}
