/**
 * Bereich einer Route: aus der Adresse (Kurzname), über scoped() geladen –
 * ohne Rolle im Bereich findet die Datenbank ihn nicht (404). Danach die
 * Tätigkeit prüfen (403). Für Seiten und Formular-Aktionen gleichermaßen.
 */
import { error } from '@sveltejs/kit';
import type { AreaAction } from '../roles.ts';
import { requireArea, requirePrincipal } from './auth/access.ts';
import { visibleAreaBySlug, type AreaSummary } from './areas.ts';
import { featuresOf } from '#lib/bereich.ts';
import type { Who } from './lager.ts';

export async function areaFor(
	locals: App.Locals,
	slug: string,
	action: AreaAction,
	ip = ''
): Promise<{ area: AreaSummary; who: Who }> {
	const p = requirePrincipal(locals);
	const area = await visibleAreaBySlug(p.personId, slug);
	if (!area) error(404, 'Nicht gefunden.');
	// Funktion des Profils (Spec Kap. 6.10): ohne sie gibt es die Seite nicht –
	// vor der Rolle geprüft, damit 403 nicht verrät, dass es sie gäbe
	if (locals.feature && !featuresOf(area.profiles)[locals.feature]) error(404, 'Nicht gefunden.');
	requireArea(locals, area.id, action);
	return { area, who: { personId: p.personId, ip } };
}

/** Ohne Profil „Träger“ (Spec Kap. 6.10): 404 für Träger in sonst freien Funktionen. */
export function requireCarriers(area: { profiles: string[] }): void {
	if (!featuresOf(area.profiles).carriers) error(404, 'Nicht gefunden.');
}

/** Formularwert als Text mit Längengrenze. */
export function formText(form: FormData, name: string, max = 200): string {
	const v = form.get(name);
	return typeof v === 'string' ? v.slice(0, max) : '';
}

/** Formularwert als ganze Zahl (sonst NaN). */
export function formInt(form: FormData, name: string): number {
	const v = formText(form, name, 12).trim();
	return /^-?\d{1,9}$/.test(v) ? Number(v) : NaN;
}
