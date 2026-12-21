/**
 * Gliederung der Bereichseinstellungen (seit 0.55.0): Übersicht mit Kacheln, Seitenmenü
 * am PC, je Thema eine Unterseite. Rein für die Anzeige; Rechte prüft der Server.
 */
export const EINST_SEITEN = [
	'arten',
	'merkmale',
	'schlagworte',
	'pruefstatus',
	'orte',
	'belege',
	'bezeichnungen',
	'personen'
] as const;
export type EinstSeite = (typeof EINST_SEITEN)[number];

export const EINST_GRUPPEN: { titel: string; seiten: EinstSeite[] }[] = [
	{ titel: 'Erfassen', seiten: ['arten', 'merkmale', 'schlagworte', 'pruefstatus'] },
	{ titel: 'Wohin es geht', seiten: ['orte'] },
	{ titel: 'Belege und Mails', seiten: ['belege'] },
	{ titel: 'Bezeichnungen', seiten: ['bezeichnungen'] },
	{ titel: 'Personen', seiten: ['personen'] }
];

export const EINST_TITEL: Record<EinstSeite, string> = {
	arten: 'Arten',
	merkmale: 'Merkmale',
	schlagworte: 'Schlagworte',
	pruefstatus: 'Prüfstatus',
	orte: 'Orte außerhalb',
	belege: 'Absender und Werkstatt',
	bezeichnungen: 'Begriffe und Kennfarbe',
	personen: 'Personen und Rollen'
};

export interface EinstStand {
	arten: number;
	merkmale: number;
	schlagworte: number;
	vorschlaege: number;
	pruefstatus: number;
	orte: number;
	absender: boolean;
	werkstatt: boolean;
	kennfarbe: boolean;
}

/** Einrichtung: was schon da ist. Prüfstatus, Werkstatt und Kennfarbe sind freiwillig. */
export function einrichtung(s: EinstStand) {
	const punkte: { seite: EinstSeite; text: string; erledigt: boolean }[] = [
		{ seite: 'arten', text: 'Arten', erledigt: s.arten > 0 },
		{ seite: 'merkmale', text: 'Merkmale', erledigt: s.merkmale > 0 },
		{ seite: 'schlagworte', text: 'Schlagworte', erledigt: s.schlagworte > 0 },
		{ seite: 'pruefstatus', text: 'Prüfstatus', erledigt: s.pruefstatus > 0 },
		{ seite: 'orte', text: 'Orte außerhalb', erledigt: s.orte > 0 },
		{ seite: 'belege', text: 'Absender', erledigt: s.absender },
		{ seite: 'belege', text: 'Werkstatt', erledigt: s.werkstatt },
		{ seite: 'bezeichnungen', text: 'Kennfarbe', erledigt: s.kennfarbe }
	];
	return {
		punkte,
		erledigt: punkte.filter((p) => p.erledigt).length,
		offen: punkte.filter((p) => !p.erledigt)
	};
}
