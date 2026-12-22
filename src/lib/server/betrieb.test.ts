/** Bewertung des Betriebs (0.65.0): Zustände je Aufgabe und gesamt. */
import { describe, expect, it } from 'vitest';
import {
	AUFGABEN,
	bewerten,
	hinweisCode,
	type Aufgabe,
	type Lauf,
	type WorkerStand
} from './betrieb.ts';

const JETZT = new Date('2026-12-21T12:00:00Z');
const vor = (min: number) => new Date(JETZT.getTime() - min * 60_000).toISOString();
const alle = (wert: boolean) =>
	Object.fromEntries(AUFGABEN.map((a) => [a, wert])) as Record<Aufgabe, boolean>;
const worker = (p: Partial<WorkerStand> = {}): WorkerStand => ({
	gestartet: vor(3 * 24 * 60),
	herzschlag: vor(1),
	version: '0.65.0',
	aktiv: alle(true),
	starts: [],
	...p
});
const lauf = (p: Partial<Lauf> = {}): Lauf => ({
	zuletzt: vor(1),
	ok: true,
	fehlerInFolge: 0,
	letzterErfolg: vor(1),
	hinweis: null,
	stunde: vor(1),
	laeufe: 1,
	fehler: 0,
	vorherLaeufe: 0,
	vorherFehler: 0,
	...p
});
const frisch = () => Object.fromEntries(AUFGABEN.map((a) => [a, lauf()]));
const zustand = (s: ReturnType<typeof bewerten>, a: Aufgabe) =>
	s.aufgaben.find((x) => x.aufgabe === a)?.zustand;

describe('Betrieb bewerten', () => {
	it('alles frisch: ok', () => {
		const s = bewerten(worker(), frisch(), JETZT);
		expect(s.ok).toBe(true);
		expect(s.aufgaben.every((a) => a.zustand === 'ok')).toBe(true);
	});

	it('ohne Worker oder mit altem Herzschlag: nicht ok', () => {
		expect(bewerten(null, {}, JETZT)).toMatchObject({ ok: false, worker: { zustand: 'fehlt' } });
		expect(bewerten(worker({ herzschlag: vor(6) }), frisch(), JETZT)).toMatchObject({
			ok: false,
			worker: { zustand: 'veraltet' }
		});
	});

	it('nicht eingerichtet: aus, zählt nicht', () => {
		const s = bewerten(
			worker({ aktiv: { ...alle(true), notfall: false } }),
			{ ...frisch(), notfall: null },
			JETZT
		);
		expect(zustand(s, 'notfall')).toBe('aus');
		expect(s.ok).toBe(true);
	});

	it('kein Lauf kurz nach dem Start: wartet; nach der Frist: veraltet', () => {
		const kurz = bewerten(worker({ gestartet: vor(2) }), { ...frisch(), aufraeumen: null }, JETZT);
		expect(zustand(kurz, 'aufraeumen')).toBe('wartet');
		expect(kurz.ok).toBe(true);
		const lange = bewerten(
			worker(),
			{ ...frisch(), aufraeumen: lauf({ zuletzt: vor(27 * 60) }) },
			JETZT
		);
		expect(zustand(lange, 'aufraeumen')).toBe('veraltet');
		expect(lange.ok).toBe(false);
		// Worker lag still, ist jetzt neu gestartet: erst nach der Frist ein Problem
		const neu = bewerten(
			worker({ gestartet: vor(2) }),
			{ ...frisch(), aufraeumen: lauf({ zuletzt: vor(40 * 60) }) },
			JETZT
		);
		expect(zustand(neu, 'aufraeumen')).toBe('wartet');
	});

	it('einzelne Fehler beim Terminplan: Warnung, ab drei: Fehler; Aufräumen sofort Fehler', () => {
		const eins = bewerten(
			worker(),
			{ ...frisch(), terminplan: lauf({ ok: false, fehlerInFolge: 2 }) },
			JETZT
		);
		expect(zustand(eins, 'terminplan')).toBe('warnung');
		expect(eins.ok).toBe(true);
		const drei = bewerten(
			worker(),
			{ ...frisch(), terminplan: lauf({ ok: false, fehlerInFolge: 3 }) },
			JETZT
		);
		expect(zustand(drei, 'terminplan')).toBe('fehler');
		expect(drei.ok).toBe(false);
		const auf = bewerten(
			worker(),
			{ ...frisch(), aufraeumen: lauf({ ok: false, fehlerInFolge: 1 }) },
			JETZT
		);
		expect(zustand(auf, 'aufraeumen')).toBe('fehler');
	});

	it('Nachprüfung: Fehler bleibt über einen Neustart, Neustart-Schleife, aussetzende Fehler', () => {
		// Worker gerade neu gestartet, alte gescheiterte Läufe: kein „wartet“, sondern Fehler
		const neu = bewerten(
			worker({ gestartet: vor(1) }),
			{
				...frisch(),
				bilder: lauf({ zuletzt: vor(2 * 24 * 60), ok: false, fehlerInFolge: 50 }),
				aufraeumen: lauf({ zuletzt: vor(10 * 24 * 60), ok: false, fehlerInFolge: 9 })
			},
			JETZT
		);
		expect(zustand(neu, 'bilder')).toBe('fehler');
		expect(zustand(neu, 'aufraeumen')).toBe('fehler');
		expect(neu.ok).toBe(false);
		// 5 Starts in 24 Stunden
		const schleife = bewerten(
			worker({ starts: [vor(600), vor(400), vor(200), vor(30), vor(2)], gestartet: vor(2) }),
			frisch(),
			JETZT
		);
		expect(schleife).toMatchObject({ ok: false, worker: { zustand: 'neustarts' } });
		expect(
			bewerten(worker({ starts: [vor(2000), vor(1800), vor(30), vor(2)] }), frisch(), JETZT).ok
		).toBe(true);
		// jeder zweite Lauf scheitert: nach 4 Läufen gestört
		const wechsel = bewerten(
			worker(),
			{ ...frisch(), mail: lauf({ ok: false, fehlerInFolge: 1, laeufe: 6, fehler: 3 }) },
			JETZT
		);
		expect(zustand(wechsel, 'mail')).toBe('fehler');
		const vorige = bewerten(
			worker(),
			{ ...frisch(), mail: lauf({ laeufe: 1, vorherLaeufe: 40, vorherFehler: 20 }) },
			JETZT
		);
		expect(zustand(vorige, 'mail')).toBe('fehler');
	});

	it('Terminplan ohne Feldzuordnung: wartet, keine Störung (0.66.3)', () => {
		const s = bewerten(
			worker(),
			{ ...frisch(), terminplan: lauf({ ok: false, fehlerInFolge: 20 }) },
			JETZT,
			true
		);
		expect(zustand(s, 'terminplan')).toBe('wartet');
		expect(s.ok).toBe(true);
	});

	it('Hinweise nur als kurzer Code', () => {
		expect(hinweisCode('http_503')).toBe('http_503');
		expect(hinweisCode('Fehler bei <b>Max</b> mit max@example.com')).toBe(
			'FehlerbeibMaxbmitmaxexample.com'
		);
		expect(hinweisCode('x'.repeat(100))).toHaveLength(40);
		expect(hinweisCode(42)).toBeNull();
		expect(hinweisCode('<>')).toBeNull();
	});
});
