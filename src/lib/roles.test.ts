import { describe, expect, it } from 'vitest';
import { AREA_ACTIONS, AREA_ROLES, isAreaRole, rolesAllow, type AreaRole } from './roles.ts';

const set = (...r: AreaRole[]) => new Set(r);

describe('Rollen je Bereich', () => {
	it('Nur lesen darf lesen, sonst nichts', () => {
		expect(rolesAllow(set('lesen'), 'lesen')).toBe(true);
		for (const a of ['bearbeiten', 'lagern', 'transport', 'einrichten'] as const) {
			expect(rolesAllow(set('lesen'), a)).toBe(false);
		}
	});
	it('Bereichsverwaltung darf alles von Bearbeiten und einrichten', () => {
		expect(rolesAllow(set('verwaltung'), 'bearbeiten')).toBe(true);
		expect(rolesAllow(set('verwaltung'), 'einrichten')).toBe(true);
		expect(rolesAllow(set('bearbeiten'), 'einrichten')).toBe(false);
	});
	it('Transport lagert, bearbeitet aber nicht', () => {
		expect(rolesAllow(set('transport'), 'lagern')).toBe(true);
		expect(rolesAllow(set('transport'), 'transport')).toBe(true);
		expect(rolesAllow(set('transport'), 'bearbeiten')).toBe(false);
	});
	it('ohne Rollen nichts', () => {
		expect(rolesAllow(undefined, 'lesen')).toBe(false);
		expect(rolesAllow(set(), 'lesen')).toBe(false);
	});
	it('jede Tätigkeit nennt nur bekannte Rollen', () => {
		for (const roles of Object.values(AREA_ACTIONS)) {
			for (const r of roles) expect(AREA_ROLES).toContain(r);
		}
		expect(isAreaRole('verwaltung')).toBe(true);
		expect(isAreaRole('admin')).toBe(false);
		expect(isAreaRole(undefined)).toBe(false);
	});
});
