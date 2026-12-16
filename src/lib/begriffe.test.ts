import { describe, expect, it } from 'vitest';
import {
	anzahl,
	mehrDativ,
	begriffe,
	der,
	ein,
	kein,
	neu,
	parseBegriff,
	STANDARD,
	validWort
} from './begriffe.ts';

describe('Begriffe je Bereich', () => {
	it('Wörter: Buchstaben, Ziffern, Leerzeichen, Bindestrich; 2–30 Zeichen', () => {
		for (const w of ['Wagen', 'Objekt', 'Kostüm-Teil', 'Teil 2', 'Ab'])
			expect(validWort(w)).toBe(true);
		for (const w of [
			'',
			'A',
			' Wagen',
			'Wagen ',
			'<b>',
			'a'.repeat(31),
			'Zwei  Leer',
			'-Teil',
			'Teil;'
		])
			expect(validWort(w), w).toBe(false);
	});

	it('ungültige oder fehlende Einträge fallen auf die Vorgabe zurück', () => {
		expect(begriffe(null)).toEqual(STANDARD);
		expect(begriffe({ teil: { ein: 'Objekt', mehr: 'Objekte', genus: 'n' } }).teil.ein).toBe(
			'Objekt'
		);
		expect(begriffe({ teil: { ein: '<x>', mehr: 'Objekte', genus: 'n' } }).teil).toEqual(
			STANDARD.teil
		);
		expect(begriffe({ teil: { ein: 'Objekt', mehr: 'Objekte', genus: 'x' } }).teil).toEqual(
			STANDARD.teil
		);
		expect(
			begriffe({ __proto__: { teil: { ein: 'Objekt', mehr: 'Objekte', genus: 'n' } } }).teil
		).toEqual(STANDARD.teil);
		expect(begriffe({}, { ein: 'Produktion', mehr: 'Produktionen', genus: 'f' }).projekt.ein).toBe(
			'Produktion'
		);
		expect(parseBegriff('Wagen')).toBeNull();
	});

	it('Artikel und Endungen nach Geschlecht', () => {
		const wagen = { ein: 'Wagen', mehr: 'Wagen', genus: 'm' as const };
		const liste = { ein: 'Produktion', mehr: 'Produktionen', genus: 'f' as const };
		expect(der(STANDARD.teil)).toBe('das Teil');
		expect(der(wagen, 'akk')).toBe('den Wagen');
		expect(der(liste, 'dat')).toBe('der Produktion');
		expect(ein(wagen, 'akk')).toBe('einen Wagen');
		expect(kein(STANDARD.teil)).toBe('kein Teil');
		expect(kein(liste)).toBe('keine Produktion');
		expect(neu(wagen)).toBe('Neuer Wagen');
		expect(neu(STANDARD.teil)).toBe('Neues Teil');
		expect(neu(liste)).toBe('Neue Produktion');
		expect(mehrDativ(STANDARD.traeger)).toBe('Trägern');
		expect(mehrDativ(wagen)).toBe('Wagen');
		expect(mehrDativ(STANDARD.teil)).toBe('Teilen');
		expect(anzahl(1, STANDARD.teil)).toBe('1 Teil');
		expect(anzahl(3, STANDARD.teil)).toBe('3 Teile');
	});
});
