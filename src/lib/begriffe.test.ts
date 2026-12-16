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
		for (const w of ['Behälter', 'Objekt', 'Objekt-Teil', 'Teil 2', 'Ab'])
			expect(validWort(w)).toBe(true);
		for (const w of [
			'',
			'A',
			' Behälter',
			'Behälter ',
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
		expect(parseBegriff('Behälter')).toBeNull();
		// zerlegte Umlaute (NFD) werden zusammengesetzt
		expect(parseBegriff({ ein: 'A\u0308nderung', mehr: 'A\u0308nderungen', genus: 'f' })?.ein).toBe(
			'Änderung'
		);
	});

	it('Artikel und Endungen nach Geschlecht', () => {
		const behaelter = { ein: 'Behälter', mehr: 'Behälter', genus: 'm' as const };
		const liste = { ein: 'Produktion', mehr: 'Produktionen', genus: 'f' as const };
		expect(der(STANDARD.teil)).toBe('das Teil');
		expect(der(behaelter, 'akk')).toBe('den Behälter');
		expect(der(liste, 'dat')).toBe('der Produktion');
		expect(ein(behaelter, 'akk')).toBe('einen Behälter');
		expect(kein(STANDARD.teil)).toBe('kein Teil');
		expect(kein(liste)).toBe('keine Produktion');
		expect(neu(behaelter)).toBe('Neuer Behälter');
		expect(neu(STANDARD.teil)).toBe('Neues Teil');
		expect(neu(liste)).toBe('Neue Produktion');
		expect(mehrDativ(STANDARD.traeger)).toBe('Trägern');
		expect(mehrDativ(behaelter)).toBe('Behältern');
		expect(mehrDativ({ ein: 'Kiste', mehr: 'Kisten', genus: 'f' })).toBe('Kisten');
		expect(mehrDativ(STANDARD.teil)).toBe('Teilen');
		expect(anzahl(1, STANDARD.teil)).toBe('1 Teil');
		expect(anzahl(3, STANDARD.teil)).toBe('3 Teile');
	});
});
