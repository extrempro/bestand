import { describe, expect, it } from 'vitest';
import { ausFormular, meldungen } from './meldungen.svelte.ts';

// zeige() wirkt nur im Browser
(globalThis as { window?: unknown }).window ??= {};

describe('Meldungen', () => {
	it('Formular-Antworten: Erfolg und Fehler in allen bisherigen Formen', () => {
		expect(ausFormular({ meldung: 'Gespeichert.' }, 200)).toEqual({
			art: 'ok',
			text: 'Gespeichert.'
		});
		expect(ausFormular({ message: 'Status gespeichert.' }, 200)).toEqual({
			art: 'ok',
			text: 'Status gespeichert.'
		});
		expect(ausFormular({ fehler: 'Gibt es nicht mehr.' }, 404)).toEqual({
			art: 'fehler',
			text: 'Gibt es nicht mehr.'
		});
		expect(ausFormular({ message: 'Nicht erlaubt.' }, 400)?.art).toBe('fehler');
		expect(ausFormular({ fehler: { foto: 'Zu groß.', name: 'Fehlt.' } }, 400)).toEqual({
			art: 'fehler',
			text: 'Zu groß. Fehlt.',
			jeFeld: true
		});
		expect(ausFormular({ errors: { form: 'Nicht gefunden: X' } }, 400)?.text).toBe(
			'Nicht gefunden: X'
		);
		// nur Feldfehler oder Erfolg ohne Text: keine Meldung (Feldfehler übernimmt das Layout)
		expect(ausFormular({ errors: { name: 'Fehlt.' } }, 400)).toBeNull();
		expect(ausFormular({ ok: true }, 200)).toBeNull();
		expect(ausFormular(null, 200)).toBeNull();
		// Erfolg zeigt keinen alten Fehlertext
		expect(ausFormular({ fehler: 'x' }, 200)).toBeNull();
	});

	it('immer nur die neueste Meldung; Schließen nur die gemeinte', () => {
		meldungen.zeige('Eins');
		const eins = meldungen.aktuell!.id;
		meldungen.zeige('Zwei', 'fehler');
		expect(meldungen.aktuell?.text).toBe('Zwei');
		meldungen.schliesse(eins);
		expect(meldungen.aktuell?.text).toBe('Zwei');
		meldungen.schliesse();
		expect(meldungen.aktuell).toBeNull();
		meldungen.zeige('   ');
		expect(meldungen.aktuell).toBeNull();
	});
});
