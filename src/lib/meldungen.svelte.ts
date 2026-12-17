/**
 * Schwebende Rückmeldungen auf Aktionen (docs/design.md, Regeln 11 und 12).
 * Seiten und Bausteine rufen `meldung(...)`; das Layout zeigt sie unten in der Mitte.
 * Antworten auf Formulare (`meldung`, `message`, `fehler`) übernimmt das Layout selbst.
 */
export type Art = 'ok' | 'fehler';

export interface Meldung {
	id: number;
	art: Art;
	text: string;
	link?: { href: string; text: string };
}

let zaehler = 0;

class Meldungen {
	/** Es steht immer nur die neueste Meldung (höchstens eine; dazu ggf. „Neue Version“) */
	aktuell = $state<Meldung | null>(null);

	zeige(text: string, art: Art = 'ok', link?: Meldung['link']) {
		// nur im Browser: auf dem Server wäre der Zustand für alle Sitzungen gemeinsam
		if (typeof window === 'undefined') return;
		const t = text.trim();
		if (!t) return;
		this.aktuell = { id: ++zaehler, art, text: t, link };
	}

	schliesse(id?: number) {
		if (!this.aktuell || (id !== undefined && this.aktuell.id !== id)) return;
		this.aktuell = null;
	}
}

export const meldungen = new Meldungen();

/** Kurzform für Seiten und Bausteine */
export function meldung(text: string, art: Art = 'ok', link?: Meldung['link']) {
	meldungen.zeige(text, art, link);
}

/** Text einer Formular-Antwort: Erfolg oder Fehler (ohne Feldfehler) */
export function ausFormular(
	form: Record<string, unknown> | null | undefined,
	status: number
): { art: Art; text: string; jeFeld?: boolean } | null {
	if (!form) return null;
	const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
	const errors =
		form.errors && typeof form.errors === 'object'
			? (form.errors as Record<string, unknown>)
			: null;
	if (status >= 400) {
		// „fehler“ ist meist ein Text, manchmal Fehler je Feld (Objekt)
		const jeFeld =
			form.fehler && typeof form.fehler === 'object'
				? Object.values(form.fehler as Record<string, unknown>)
						.filter((v) => typeof v === 'string')
						.join(' ')
				: null;
		const allgemein = s(form.fehler) ?? s(form.message) ?? s(errors?.form);
		if (allgemein) return { art: 'fehler', text: allgemein };
		// Fehler je Feld: stehen meist schon am Feld; das Layout zeigt dann nur den Hinweis darauf
		return s(jeFeld) ? { art: 'fehler', text: s(jeFeld)!, jeFeld: true } : null;
	}
	const text = s(form.meldung) ?? s(form.message);
	return text ? { art: 'ok', text } : null;
}
