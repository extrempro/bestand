/**
 * Entscheidung bei der Anmeldung über Entra (Spec Kap. 3, 4) – ohne
 * Datenbank und Netzwerk, damit sie sich testen lässt.
 */
import type { AreaRole } from '../../roles.ts';

export interface GroupRoleMapping {
	groupId: string;
	areaId: string;
	role: AreaRole;
}

export interface EntraLoginInput {
	email: string;
	/** IDs aller (auch verschachtelten) Gruppen der Person */
	groupIds: readonly string[];
	accountEnabled: boolean;
	/** Gruppe der System-Admins; ohne Wert gibt es keine Admins über Entra */
	adminGroupId: string | null;
	mappings: readonly GroupRoleMapping[];
	/** Hat die Person schon eine in der App vergebene Rolle? (seit 0.60.0) */
	appRoles?: boolean;
}

export type EntraLoginDenied = 'account_disabled' | 'no_email' | 'no_access';

export type EntraLoginResult =
	| {
			ok: true;
			email: string;
			systemAdmin: boolean;
			roles: GroupRoleMapping[];
	  }
	| { ok: false; reason: EntraLoginDenied };

export function resolveEntraLogin(input: EntraLoginInput): EntraLoginResult {
	if (!input.accountEnabled) return { ok: false, reason: 'account_disabled' };
	const email = input.email.trim();
	if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 320) {
		return { ok: false, reason: 'no_email' };
	}
	const groups = new Set(input.groupIds.map((g) => g.toLowerCase()));
	const systemAdmin = !!input.adminGroupId && groups.has(input.adminGroupId.toLowerCase());
	const seen = new Set<string>();
	const roles: GroupRoleMapping[] = [];
	for (const m of input.mappings) {
		const groupId = m.groupId.toLowerCase();
		if (!groups.has(groupId)) continue;
		const key = `${m.areaId}|${m.role}|${groupId}`;
		if (seen.has(key)) continue;
		seen.add(key);
		roles.push({ groupId, areaId: m.areaId, role: m.role });
	}
	// Zugang nur mit einer Rolle in einem Bereich oder als System-Admin
	if (!systemAdmin && roles.length === 0 && !input.appRoles)
		return { ok: false, reason: 'no_access' };
	return { ok: true, email, systemAdmin, roles };
}

/** Meldungen für die Anmeldeseite. Keine Details, die Angreifern helfen. */
export const DENIED_MESSAGES: Record<string, string> = {
	account_disabled: 'Dein Konto ist gesperrt. Wende dich bitte an die IT.',
	no_email:
		'Für dein Microsoft-Konto ist keine E-Mail-Adresse hinterlegt. Wende dich bitte an die IT.',
	no_access: 'Du hast noch keinen Zugang zu einem Bereich. Wende dich bitte an die IT.',
	not_configured: 'Die Anmeldung mit Microsoft ist noch nicht eingerichtet.',
	conflict:
		'Für deine E-Mail-Adresse gibt es bereits ein anderes Konto. Wende dich bitte an die IT.',
	failed: 'Die Anmeldung hat nicht geklappt. Versuch es bitte noch einmal.'
};
