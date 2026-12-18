/**
 * Keeps what people type or scan before the page is interactive.
 *
 * While hydrating, Svelte writes server values back into form fields and drops what was typed
 * in the meantime (slow devices, hand scanners). `merken` runs in the client `init` hook, before
 * hydration: it notes fields already changed and listens for further input. `wiederherstellen`
 * runs once hydration is done and puts those values back, announcing them with `input` events so
 * bindings and the leave guard see them.
 */

type Feld = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Stand = { value: string; checked: boolean };

/** Fired on a field right before a value from before hydration is put back (leave guard). */
export const VOR_EINGABE = 'bestand-vor-eingabe';

const gemerkt = new Map<Feld, Stand>();
let aktiv = false;

function istFeld(el: EventTarget | null): el is Feld {
	return (
		el instanceof HTMLInputElement ||
		el instanceof HTMLTextAreaElement ||
		el instanceof HTMLSelectElement
	);
}

function ohneWert(el: Feld): boolean {
	if (el instanceof HTMLSelectElement) return el.multiple;
	return el instanceof HTMLInputElement && ['file', 'password', 'hidden'].includes(el.type);
}

function istWahl(el: Feld): el is HTMLInputElement {
	return el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');
}

function geaendert(el: Feld): boolean {
	if (el instanceof HTMLSelectElement) {
		const vorgabe = Math.max(
			0,
			[...el.options].findIndex((o) => o.defaultSelected)
		);
		return el.selectedIndex !== vorgabe;
	}
	if (istWahl(el)) return el.checked !== el.defaultChecked;
	return el.value !== el.defaultValue;
}

function merke(el: Feld) {
	if (ohneWert(el)) return;
	gemerkt.set(el, { value: el.value, checked: 'checked' in el ? el.checked : false });
}

function beiEingabe(event: Event) {
	if (istFeld(event.target)) merke(event.target);
}

export function merken() {
	if (aktiv) return;
	aktiv = true;
	// Only on a fresh page load: values the browser itself restores (back button, reload in some
	// browsers) may be outdated and must not be pushed into the page.
	const art = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type;
	if (art === 'navigate') {
		for (const el of document.querySelectorAll('input, textarea, select')) {
			if (istFeld(el) && geaendert(el)) merke(el);
		}
	}
	document.addEventListener('input', beiEingabe, true);
	document.addEventListener('change', beiEingabe, true);
}

export function wiederherstellen() {
	if (!aktiv) return;
	aktiv = false;
	document.removeEventListener('input', beiEingabe, true);
	document.removeEventListener('change', beiEingabe, true);
	for (const [el, stand] of gemerkt) {
		if (!el.isConnected) continue;
		if (istWahl(el)) {
			// A radio is restored through the one that was chosen; a change on a deselected radio
			// would set a group binding to the wrong value
			if (el.type === 'radio' && !stand.checked) continue;
			if (el.checked === stand.checked) continue;
			el.dispatchEvent(new Event(VOR_EINGABE, { bubbles: true }));
			el.checked = stand.checked;
		} else {
			if (el.value === stand.value) {
				// Svelte kept the value itself (field with a binding): the leave guard must still count
				// it as a change, so it notes the form as it was served before the value comes back
				if (geaendert(el)) {
					if (el instanceof HTMLSelectElement)
						el.selectedIndex = Math.max(
							0,
							[...el.options].findIndex((o) => o.defaultSelected)
						);
					else el.value = el.defaultValue;
					el.dispatchEvent(new Event(VOR_EINGABE, { bubbles: true }));
					el.value = stand.value;
				}
				continue;
			}
			el.dispatchEvent(new Event(VOR_EINGABE, { bubbles: true }));
			el.value = stand.value;
		}
		el.dispatchEvent(new Event('input', { bubbles: true }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
	}
	gemerkt.clear();
}
