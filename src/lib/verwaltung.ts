/**
 * Gliederung der Verwaltung (seit 0.63.0): Seitenmenü am PC und Gruppen der Übersicht.
 * Rein für die Anzeige; Rechte prüft der Server.
 */
export const VERW_SEITEN = [
	'personen',
	'protokoll',
	'rollen',
	'bereiche',
	'terminplan',
	'darstellung',
	'rueckmeldungen',
	'betrieb'
] as const;
export type VerwSeite = (typeof VERW_SEITEN)[number];

const TITEL: Record<VerwSeite, string> = {
	personen: 'Personen',
	protokoll: 'Protokoll',
	rollen: 'Umstieg von Gruppen',
	bereiche: 'Bereiche',
	terminplan: 'Terminplan',
	darstellung: 'Darstellung',
	rueckmeldungen: 'Rückmeldungen',
	betrieb: 'Betrieb'
};

/** Titel einer Seite; der Terminplan trägt den Begriff für Projekte (z. B. „Projekte und Terminplan“). */
export function verwTitel(s: VerwSeite, projekteMehr: string): string {
	return s === 'terminplan' ? `${projekteMehr} und Terminplan` : TITEL[s];
}

/** `rollen` erscheint nur, solange der Umstieg offen ist. */
export const VERW_GRUPPEN: { titel: string; seiten: VerwSeite[] }[] = [
	{ titel: 'Zugang', seiten: ['personen', 'protokoll', 'rollen'] },
	{ titel: 'Inhalte', seiten: ['bereiche', 'terminplan'] },
	{ titel: 'Aussehen und Betrieb', seiten: ['darstellung', 'rueckmeldungen', 'betrieb'] }
];
