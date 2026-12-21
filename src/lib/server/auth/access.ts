/**
 * Rechte einer angemeldeten Person (Spec Kap. 3): System-Admin und Rollen je
 * Bereich. Wird je Anfrage in hooks.server.ts geladen; Prüfungen immer auf
 * dem Server. Die Datenbank trennt die Bereiche zusätzlich (RLS, scoped()).
 */
import { error } from '@sveltejs/kit';
import { and, eq, isNull, gt, or, sql } from 'drizzle-orm';
import { isAreaRole, rolesAllow, type AreaAction, type AreaRole } from '../../roles.ts';
import { db } from '../db/index.ts';
import { areas, personAreaRoles } from '../db/schema.ts';

export interface Principal {
	personId: string;
	systemAdmin: boolean;
	/** Bereichs-ID → Rollen (nur aktive Bereiche) */
	roles: Map<string, Set<AreaRole>>;
}

export async function loadPrincipal(personId: string, systemAdmin: boolean): Promise<Principal> {
	const rows = await db
		.select({ areaId: personAreaRoles.areaId, role: personAreaRoles.role })
		.from(personAreaRoles)
		.innerJoin(areas, and(eq(areas.id, personAreaRoles.areaId), eq(areas.active, true)))
		.where(
			and(
				eq(personAreaRoles.personId, personId),
				// Rollen mit Ablauf gelten nur bis dahin (seit 0.60.0)
				or(isNull(personAreaRoles.validUntil), gt(personAreaRoles.validUntil, sql`now()`))
			)
		);
	const roles = new Map<string, Set<AreaRole>>();
	for (const r of rows) {
		if (!isAreaRole(r.role)) continue;
		const set = roles.get(r.areaId) ?? new Set<AreaRole>();
		set.add(r.role);
		roles.set(r.areaId, set);
	}
	return { personId, systemAdmin, roles };
}

/** Darf die Person diese Tätigkeit im Bereich? System-Admins nur mit Rolle im Bereich. */
export function mayInArea(p: Principal | null, areaId: string, action: AreaAction): boolean {
	return !!p && rolesAllow(p.roles.get(areaId), action);
}

/** Angemeldete Person oder 401. */
export function requirePrincipal(locals: App.Locals): Principal {
	if (!locals.principal) error(401, 'Bitte melde dich an.');
	return locals.principal;
}

/** Nur System-Admins, sonst 403. */
export function requireSystemAdmin(locals: App.Locals): Principal {
	const p = requirePrincipal(locals);
	if (!p.systemAdmin) error(403, 'Dafür fehlt dir das Recht.');
	return p;
}

/**
 * Bereich mit Recht: ohne Rolle im Bereich 404 (der Bereich bleibt verborgen),
 * mit Rolle, aber ohne diese Tätigkeit 403.
 */
export function requireArea(locals: App.Locals, areaId: string, action: AreaAction): Principal {
	const p = requirePrincipal(locals);
	if (!p.roles.has(areaId)) error(404, 'Nicht gefunden.');
	if (!mayInArea(p, areaId, action)) error(403, 'Dafür fehlt dir das Recht.');
	return p;
}

/**
 * Bereichsübergreifende Daten (Projekte): eine Rolle in irgendeinem Bereich,
 * bei `role` genau diese Rolle; sonst 403.
 */
/**
 * Eine bestimmte Rolle in irgendeinem Bereich; ohne Angabe eine Rolle, die mehr als
 * Einzelteile sehen darf (Gäste nicht, seit 0.66.0).
 */
export function requireAnyRole(locals: App.Locals, role?: AreaRole): Principal {
	const p = requirePrincipal(locals);
	const ok = [...p.roles.values()].some((s) => (role ? s.has(role) : rolesAllow(s, 'einsehen')));
	if (!ok) error(403, 'Dafür fehlt dir das Recht.');
	return p;
}

export function hasAnyRole(p: Principal | null, role: AreaRole): boolean {
	return !!p && [...p.roles.values()].some((s) => s.has(role));
}
