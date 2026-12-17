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
	return el instanceof HTMLInputElement && ['file', 'password', 'hidden'].includes(el.type);
}

function geaendert(el: Feld): boolean {
	if (el instanceof HTMLSelectElement) {
		return [...el.options].some((o) => o.selected !== o.defaultSelected);
	}
	if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
		return el.checked !== el.defaultChecked;
	}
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
	for (const el of document.querySelectorAll('input, textarea, select')) {
		if (istFeld(el) && geaendert(el)) merke(el);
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
		const istWahl =
			el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');
		if (istWahl) {
			if (el.checked === stand.checked) continue;
			el.checked = stand.checked;
		} else {
			if (el.value === stand.value) continue;
			el.value = stand.value;
		}
		el.dispatchEvent(new Event('input', { bubbles: true }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
	}
	gemerkt.clear();
}
