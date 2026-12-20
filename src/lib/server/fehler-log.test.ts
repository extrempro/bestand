import { describe, expect, it } from 'vitest';
import { fehlerKurz } from './fehler-log.ts';

describe('fehlerKurz (Log der Fehlernummer)', () => {
	it('mehrzeilige Meldung ergibt eine Zeile ohne eingeschleuste Einträge', () => {
		const e = new Error(
			'Kurz\nFehler F-FAKE01 GET /x: Error: gefälscht\n    at gefaelscht (x.ts:1:1)'
		);
		const z = fehlerKurz(e);
		expect(z).not.toMatch(/[\r\n]/);
		expect(z).toMatch(/^Error: Kurz \|/);
		expect(z).not.toContain('F-FAKE01');
		expect(z).not.toContain('gefaelscht (x.ts');
	});
	it('Datenbankfehler ohne Abfrage und Parameter', () => {
		const e = new Error(
			'Failed query: insert into feedback ...\nparams: 00000000-0000-4000-8000-000000000001,Geheim',
			{
				cause: { code: '23514', constraint_name: 'feedback_technik' }
			}
		);
		const z = fehlerKurz(e);
		expect(z).toBe('Error (Datenbank) code=23514 constraint=feedback_technik');
	});
	it('Steuer- und Richtungszeichen werden entfernt, Länge begrenzt', () => {
		const z = fehlerKurz(new Error('a\u202eb\u0007c' + 'x'.repeat(500)));
		expect(z.includes('\u202e') || z.includes('\u0007')).toBe(false);
		expect(z.split(' | ')[0].length).toBeLessThanOrEqual(200);
		expect(fehlerKurz('kein Error')).toBe('unbekannt');
	});
});
