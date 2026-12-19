import { describe, expect, it } from 'vitest';
import { initialen, wechselZiel } from './bereichswechsel.ts';

const mitTraeger = { slug: 'bereich-b', profiles: ['carrier'], rollen: ['lesen'] } as const;
const ohne = { slug: 'bereich-c', profiles: [], rollen: ['bearbeiten'] } as const;

describe('Bereichswechsel', () => {
	it('nimmt Listen mit, die es im Ziel gibt', () => {
		expect(wechselZiel('/bereich/bereich-a/teile', mitTraeger)).toBe('/bereich/bereich-b/teile');
		expect(wechselZiel('/bereich/bereich-a/traeger/', mitTraeger)).toBe(
			'/bereich/bereich-b/traeger'
		);
		expect(wechselZiel('/bereich/bereich-a/lager', ohne)).toBe('/bereich/bereich-c/lager');
	});
	it('ohne Profil oder Rolle: Startseite des Bereichs', () => {
		expect(wechselZiel('/bereich/bereich-a/traeger', ohne)).toBe('/bereich/bereich-c');
		expect(wechselZiel('/bereich/bereich-a/transporte', ohne)).toBe('/bereich/bereich-c');
		expect(wechselZiel('/bereich/bereich-a/einstellungen', mitTraeger)).toBe('/bereich/bereich-b');
		expect(wechselZiel('/bereich/bereich-a/scannen', mitTraeger)).toBe('/bereich/bereich-b');
		expect(wechselZiel('/bereich/bereich-a/scannen', ohne)).toBe('/bereich/bereich-c/scannen');
		expect(
			wechselZiel('/bereich/bereich-a/stapler', { ...mitTraeger, rollen: ['transport'] })
		).toBe('/bereich/bereich-b/stapler');
	});
	it('Detailseiten, Unbekanntes und fremde Pfade: Startseite', () => {
		for (const p of [
			'/bereich/bereich-a/teile/0f8e',
			'/bereich/bereich-a/teile/neu',
			'/bereich/bereich-a/constructor',
			'/bereich/bereich-a/__proto__',
			'/bereich/bereich-a',
			'/projekte',
			'//example.com/teile',
			'/bereich/bereich-a/teile?x=1'
		])
			expect(wechselZiel(p, mitTraeger)).toBe('/bereich/bereich-b');
	});
	it('Kurzname wird kodiert', () => {
		expect(wechselZiel('/bereich/x/teile', { ...ohne, slug: 'a/b' })).toBe('/bereich/a%2Fb/teile');
	});
	it('Initialen für Person und Bereich', () => {
		expect(initialen('Bereich A')).toBe('BA');
		expect(initialen('  ägypten')).toBe('Ä');
		expect(initialen('—')).toBe('?');
		expect(initialen('Max Muster')).toBe('MM');
		expect(initialen('Ina')).toBe('I');
		expect(initialen('Ina von Beispiel')).toBe('IB');
		expect(initialen('')).toBe('?');
	});
	it('Unterseiten der Einstellungen bleiben, andere Unterseiten nicht (0.55.0)', () => {
		const verwaltung = { slug: 'bereich-b', profiles: [], rollen: ['verwaltung'] as const };
		expect(wechselZiel('/bereich/bereich-a/einstellungen/arten', verwaltung)).toBe(
			'/bereich/bereich-b/einstellungen/arten'
		);
		expect(wechselZiel('/bereich/bereich-a/einstellungen/gibtsnicht', verwaltung)).toBe(
			'/bereich/bereich-b'
		);
		expect(wechselZiel('/bereich/bereich-a/teile/neu', verwaltung)).toBe('/bereich/bereich-b');
	});
});
