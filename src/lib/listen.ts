/**
 * Listen (docs/design.md Regel 20): Filter wirken sofort. Felder mit `data-sofort` senden das
 * GET-Formular selbst ab – Auswahllisten sofort, Suchfelder nach einer kurzen Pause beim Tippen.
 * Ohne JavaScript bleibt der Knopf „Anzeigen“ (Klasse `ohne-js`).
 */
import { goto } from '$app/navigation';

export const TIPP_PAUSE_MS = 350;

/** Adresse aus dem Formular ohne leere Felder (kürzer, sauber zum Teilen) */
export function formularAdresse(form: HTMLFormElement): string {
	const q = new URLSearchParams();
	for (const [k, v] of new FormData(form)) if (typeof v === 'string' && v.trim()) q.append(k, v);
	const s = q.toString();
	const ziel = new URL(form.action || location.href, location.href);
	return s ? `${ziel.pathname}?${s}` : ziel.pathname;
}

export function autoAbsenden(form: HTMLFormElement) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const senden = () => {
		clearTimeout(timer);
		form.requestSubmit();
	};
	// auf dem Dokument lauschen: auch Felder außerhalb, die per `form=` dazugehören (Sortierung)
	const istSofort = (t: EventTarget | null): t is HTMLInputElement | HTMLSelectElement =>
		(t instanceof HTMLInputElement || t instanceof HTMLSelectElement) &&
		t.form === form &&
		t.hasAttribute('data-sofort');
	const beimTippen = (e: Event) => {
		if (!istSofort(e.target) || !(e.target instanceof HTMLInputElement)) return;
		clearTimeout(timer);
		timer = setTimeout(senden, TIPP_PAUSE_MS);
	};
	const beiAenderung = (e: Event) => {
		if (istSofort(e.target) && e.target instanceof HTMLSelectElement) senden();
	};
	// selbst navigieren: Fokus und Scrollstand bleiben, der Verlauf füllt sich nicht beim Tippen
	const beimAbsenden = (e: SubmitEvent) => {
		e.preventDefault();
		clearTimeout(timer);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad der eigenen Seite (form.action)
		goto(formularAdresse(form), { replace: true, reset: false });
	};
	document.addEventListener('input', beimTippen);
	document.addEventListener('change', beiAenderung);
	// Klick auf einen Link (Chip, Filter entfernen) während der Tipp-Pause: der Link gewinnt
	const beimKlick = (e: MouseEvent) => {
		if (e.target instanceof Element && e.target.closest('a[href]')) clearTimeout(timer);
	};
	form.addEventListener('submit', beimAbsenden);
	document.addEventListener('click', beimKlick, true);
	form.dataset.bereit = '';
	return {
		destroy() {
			clearTimeout(timer);
			document.removeEventListener('input', beimTippen);
			document.removeEventListener('change', beiAenderung);
			form.removeEventListener('submit', beimAbsenden);
			document.removeEventListener('click', beimKlick, true);
		}
	};
}

/** Adresse mit geänderten Parametern; leere Werte fallen weg, `n` (weitere anzeigen) immer. */
export function mitParametern(
	basis: string,
	aktuell: Pick<URLSearchParams, 'entries'>,
	neu: Record<string, string | null>
): string {
	const q = new URLSearchParams([...aktuell.entries()]);
	q.delete('n');
	for (const [k, v] of Object.entries(neu)) {
		if (v) q.set(k, v);
		else q.delete(k);
	}
	const s = q.toString();
	return s ? `${basis}?${s}` : basis;
}
