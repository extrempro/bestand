/**
 * Rollen je Bereich und was sie dürfen (Spec Kap. 3).
 * Gilt auf dem Server (Rechteprüfung) und im Browser (Anzeige).
 */
export const AREA_ROLES = [
	'verwaltung',
	'bearbeiten',
	'transport',
	'lesen',
	'werkstatt',
	'gast'
] as const;
export type AreaRole = (typeof AREA_ROLES)[number];

export const ROLE_LABELS: Record<AreaRole, string> = {
	verwaltung: 'Bereichsverwaltung',
	bearbeiten: 'Bearbeiten',
	transport: 'Transport',
	lesen: 'Nur lesen',
	werkstatt: 'Werkstatt',
	gast: 'Gast'
};

/**
 * Rollen, die sich mit „Rolle geben“ vergeben lassen. „Gast“ nur über eine Einladung und nur
 * an Gastkonten (seit 0.62.0).
 */
export const VERGEBBARE_ROLLEN = AREA_ROLES.filter(
	(r): r is Exclude<AreaRole, 'gast'> => r !== 'gast'
);

/**
 * Tätigkeiten in einem Bereich und die Rollen, die sie dürfen.
 * „Bereichsverwaltung“ darf alles von „Bearbeiten“ und richtet das Lager ein;
 * „Transport“ beantwortet Transporte und lagert ein und aus; „Werkstatt“ liest
 * und setzt den Status von Änderungsscheinen.
 */
export const AREA_ACTIONS = {
	/** Einzelteile ansehen – auch Gäste */
	lesen: ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt', 'gast'],
	/**
	 * Alles Übrige ansehen: Lager, Träger, Mengenartikel, Transporte, Änderungsscheine, Projekte,
	 * Verlauf – Gäste nicht (seit 0.66.0, auch in der Datenbank)
	 */
	einsehen: ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'],
	/** Listen exportieren (CSV) – Gäste nicht */
	exportieren: ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'],
	/** Merklisten und Belege – Gäste nicht */
	merken: ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'],
	bearbeiten: ['verwaltung', 'bearbeiten'],
	lagern: ['verwaltung', 'bearbeiten', 'transport'],
	transport: ['transport'],
	einrichten: ['verwaltung'],
	/** Status von Änderungsscheinen setzen */
	werkstatt: ['verwaltung', 'bearbeiten', 'werkstatt']
} as const satisfies Record<string, readonly AreaRole[]>;
export type AreaAction = keyof typeof AREA_ACTIONS;

export function isAreaRole(value: unknown): value is AreaRole {
	return typeof value === 'string' && (AREA_ROLES as readonly string[]).includes(value);
}

export function rolesAllow(roles: ReadonlySet<AreaRole> | undefined, action: AreaAction): boolean {
	if (!roles) return false;
	return (AREA_ACTIONS[action] as readonly AreaRole[]).some((r) => roles.has(r));
}
