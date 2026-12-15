/**
 * Rollen je Bereich und was sie dürfen (Spec Kap. 3).
 * Gilt auf dem Server (Rechteprüfung) und im Browser (Anzeige).
 */
export const AREA_ROLES = ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'] as const;
export type AreaRole = (typeof AREA_ROLES)[number];

export const ROLE_LABELS: Record<AreaRole, string> = {
	verwaltung: 'Bereichsverwaltung',
	bearbeiten: 'Bearbeiten',
	transport: 'Transport',
	lesen: 'Nur lesen',
	werkstatt: 'Werkstatt'
};

/**
 * Tätigkeiten in einem Bereich und die Rollen, die sie dürfen.
 * „Bereichsverwaltung“ darf alles von „Bearbeiten“ und richtet das Lager ein;
 * „Transport“ beantwortet Transporte und lagert ein und aus; „Werkstatt“ liest
 * und setzt den Status von Änderungsscheinen.
 */
export const AREA_ACTIONS = {
	lesen: ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'],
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
