import { describe, expect, it } from 'vitest';
import { EINST_GRUPPEN, EINST_SEITEN, einrichtung } from './einstellungen.ts';

describe('Einstellungen: Gliederung', () => {
	it('jede Seite steht in genau einer Gruppe', () => {
		const alle = EINST_GRUPPEN.flatMap((g) => g.seiten);
		expect([...alle].sort()).toEqual([...EINST_SEITEN].sort());
	});
	it('Einrichtung zählt erledigte Punkte und nennt offene', () => {
		const r = einrichtung({
			arten: 2,
			merkmale: 1,
			schlagworte: 0,
			vorschlaege: 0,
			pruefstatus: 0,
			orte: 3,
			absender: true,
			werkstatt: false,
			kennfarbe: true
		});
		expect(r.erledigt).toBe(5);
		expect(r.offen.map((p) => p.text)).toEqual(['Schlagworte', 'Prüfstatus', 'Empfänger']);
	});
});
