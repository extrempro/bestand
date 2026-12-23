/** Formularwerte eines Teils lesen (gemeinsam für Erfassen und Ändern). */
import type { ItemInput } from './teile.ts';
import { formText } from './bereich.ts';

export function readItemForm(f: FormData): ItemInput {
	return {
		title: formText(f, 'titel', 300),
		size: formText(f, 'groesse', 20),
		condition: formText(f, 'zustand', 10),
		status: formText(f, 'status', 10),
		value: formText(f, 'wert', 20),
		origin: formText(f, 'herkunft', 4),
		weight: formText(f, 'gewicht', 16),
		tagIds: f
			.getAll('tags')
			.slice(0, 30)
			.map((v) => String(v).slice(0, 40)),
		// die leere Zeile der Auswahlliste zählt nicht
		projectIds: f
			.getAll('projekte')
			.map((v) => String(v).slice(0, 40))
			.filter(Boolean)
			.slice(0, 30),
		checkId: formText(f, 'pruefung', 40),
		place: formText(f, 'ort', 60),
		note: formText(f, 'notiz', 1000),
		attr: (id: string) => formText(f, `m_${id}`, 300)
	};
}

/** Werte zurück ins Formular (nach Fehlern), ohne Dateien. */
export function formEcho(f: FormData): Record<string, string | string[]> {
	const out: Record<string, string | string[]> = {};
	for (const [k, v] of f.entries()) {
		if (typeof v !== 'string' || k.length > 60) continue;
		if (k === 'tags' || k === 'projekte') {
			// doppelte nicht zurückgeben (Schlüssel in der Anzeige)
			const t = v.slice(0, 40);
			const bisher = (out[k] as string[]) ?? [];
			if (t && !bisher.includes(t) && bisher.length < 20) out[k] = [...bisher, t];
		} else out[k] = v.slice(0, 500);
	}
	return out;
}

const FIELD: Record<string, string> = {
	title: 'titel',
	size: 'groesse',
	place: 'ort',
	value: 'wert',
	origin: 'herkunft',
	weight: 'gewicht',
	check: 'pruefung',
	code: 'kennung',
	type: 'art',
	photo: 'foto',
	projects: 'projekte'
};

/** Fehler des Servers auf die Feldnamen des Formulars abbilden. */
export function formErrors(errors: Record<string, string>): Record<string, string> {
	return Object.fromEntries(Object.entries(errors).map(([k, v]) => [FIELD[k] ?? k, v]));
}
