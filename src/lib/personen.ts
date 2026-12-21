/** Anzeige von Personen und Rollen (seit 0.60.0); Rechte prüft der Server. */
import { ROLE_LABELS, type AreaRole } from './roles.ts';

export const APP_QUELLE = 'app';

export interface RolleAnzeige {
	areaId: string;
	areaName: string;
	areaSlug: string;
	role: AreaRole;
	quelle: string;
	grantedByName: string | null;
	grantedAt: Date | string | null;
	validUntil: Date | string | null;
}

const tag = new Intl.DateTimeFormat('de-DE', {
	day: '2-digit',
	month: '2-digit',
	year: 'numeric',
	timeZone: 'Europe/Berlin'
});
export const datum = (d: Date | string | null) => (d ? tag.format(new Date(d)) : '');

/** „Bearbeiten · bis 31.03.2027“ */
export function rolleText(r: Pick<RolleAnzeige, 'role' | 'validUntil'>): string {
	return `${ROLE_LABELS[r.role]}${r.validUntil ? ` · bis ${datum(r.validUntil)}` : ''}`;
}

/** Herkunft: „in der App vergeben von …, am …“ oder „aus einer Entra-Gruppe“ */
export function herkunft(r: RolleAnzeige): string {
	if (r.quelle !== APP_QUELLE) return 'aus einer Entra-Gruppe (läuft aus)';
	const wer = r.grantedByName ? ` von ${r.grantedByName}` : '';
	return `in der App vergeben${wer}${r.grantedAt ? `, am ${datum(r.grantedAt)}` : ''}`;
}

/** Rollen nach Bereich gruppiert, für die Liste */
export function nachBereich(rollen: RolleAnzeige[]) {
	const m = new Map<string, { name: string; rollen: RolleAnzeige[] }>();
	for (const r of rollen) {
		const e = m.get(r.areaId) ?? { name: r.areaName, rollen: [] };
		e.rollen.push(r);
		m.set(r.areaId, e);
	}
	return [...m.values()];
}

/** Heute als JJJJ-MM-TT (frühestes Datum im Datumsfeld) */
export function heute(): string {
	return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}

/** Heute in `tage` Tagen als JJJJ-MM-TT (Berlin) */
export function inTagen(tage: number): string {
	return new Date(Date.now() + tage * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});
}
