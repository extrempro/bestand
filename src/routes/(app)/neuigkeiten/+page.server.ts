import { NEUIGKEITEN } from '#lib/neuigkeiten.ts';
import type { PageServerLoad } from './$types';

/** Zuerst so viele Versionen, dann je Klick so viele mehr (seit 0.59.2). */
const ANFANG = 5;
const SCHRITT = 10;

/**
 * Neuigkeiten vom Server statt im Programmcode der Seite (seit 0.59.2): nur die gezeigten
 * Versionen; `?anzahl=` hält den Stand in der Adresse (geht ohne JavaScript und mit „Zurück“).
 */
export const load: PageServerLoad = ({ url }) => {
	const roh = Number.parseInt(url.searchParams.get('anzahl') ?? '', 10);
	const anzahl = Math.min(NEUIGKEITEN.length, Number.isFinite(roh) && roh > ANFANG ? roh : ANFANG);
	return {
		neuigkeiten: NEUIGKEITEN.slice(0, anzahl),
		gesamt: NEUIGKEITEN.length,
		schritt: SCHRITT
	};
};
