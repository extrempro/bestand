/**
 * Bereichswechsel im Kopf (docs/design.md, Rahmen): Wer in Bereich A eine
 * Liste offen hat, landet in Bereich B wieder auf derselben Liste – wenn es
 * sie dort gibt und die Rolle reicht. Detailseiten (mit ID) und alles andere
 * führen auf die Startseite des Bereichs. Nur Anzeige-Logik; Rechte prüft der
 * Server auf jeder Seite.
 */
import { featuresOf } from './bereich.ts';
import { EINST_SEITEN } from './einstellungen.ts';
import { rolesAllow, type AreaRole } from './roles.ts';

export interface WechselBereich {
	slug: string;
	profiles: readonly string[];
	rollen: readonly AreaRole[];
}

type Bedingung = (f: ReturnType<typeof featuresOf>, r: ReadonlySet<AreaRole>) => boolean;
const immer: Bedingung = () => true;
/** Listen, die mitgenommen werden, und wann es sie im Ziel gibt (wie im Hauptmenü) */
const LISTEN: Record<string, Bedingung> = {
	teile: immer,
	mengen: immer,
	lager: immer,
	aenderungen: immer,
	merklisten: immer,
	zusammenstellungen: immer,
	traeger: (f) => f.carriers,
	transporte: (f) => f.transports,
	scannen: (f, r) => rolesAllow(r, 'bearbeiten') || (rolesAllow(r, 'lagern') && f.carriers),
	stapler: (f, r) => f.transports && rolesAllow(r, 'transport'),
	einstellungen: (_f, r) => rolesAllow(r, 'einrichten')
};

/** Adresse im Ziel-Bereich für den aktuellen Pfad (ohne Abfrageteil). */
export function wechselZiel(pfad: string, ziel: WechselBereich): string {
	// Kurzname kommt vom Server (geprüft); zur Sicherheit kodiert
	const start = `/bereich/${encodeURIComponent(ziel.slug)}`;
	const m = /^\/bereich\/[a-z0-9-]+\/([a-z]+)(?:\/([a-z]+))?\/?$/.exec(pfad);
	if (!m || !Object.hasOwn(LISTEN, m[1])) return start;
	// Unterseiten nur bei den Einstellungen (feste Liste, seit 0.55.0)
	const unter =
		m[2] && m[1] === 'einstellungen' && (EINST_SEITEN as readonly string[]).includes(m[2])
			? `/${m[2]}`
			: '';
	if (m[2] && !unter) return start;
	return LISTEN[m[1]](featuresOf(ziel.profiles), new Set(ziel.rollen))
		? `${start}/${m[1]}${unter}`
		: start;
}

/** Initialen (höchstens zwei): für die Person und als Kürzel eines Bereichs */
export function initialen(name: string): string {
	const teile = name.trim().split(/\s+/).filter(Boolean);
	const b = (s: string) => (/[\p{L}\p{N}]/u.exec(s)?.[0] ?? '').toLocaleUpperCase('de-DE');
	const r = teile.length > 1 ? b(teile[0]) + b(teile[teile.length - 1]) : b(teile[0] ?? '');
	return r || '?';
}
