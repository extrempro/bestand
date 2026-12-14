import { describe, expect, it } from 'vitest';
import { resolveEntraLogin, type GroupRoleMapping } from './entra-login.ts';

const G = {
	admin: 'aaaaaaaa-0000-0000-0000-000000000001',
	a: 'aaaaaaaa-0000-0000-0000-000000000002',
	b: 'aaaaaaaa-0000-0000-0000-000000000003'
};
const AREA_A = '00000000-0000-0000-0000-00000000000a';
const AREA_B = '00000000-0000-0000-0000-00000000000b';
const mappings: GroupRoleMapping[] = [
	{ groupId: G.a, areaId: AREA_A, role: 'bearbeiten' },
	{ groupId: G.b, areaId: AREA_B, role: 'lesen' },
	{ groupId: G.b.toUpperCase(), areaId: AREA_B, role: 'lesen' }
];
const base = {
	email: 'ina.beispiel@example.com',
	accountEnabled: true,
	adminGroupId: G.admin,
	mappings
};

describe('Entscheidung bei der Anmeldung über Entra', () => {
	it('Rollen nur aus den eigenen Gruppen, ohne Doppelte', () => {
		const r = resolveEntraLogin({ ...base, groupIds: [G.b] });
		expect(r).toEqual({
			ok: true,
			email: base.email,
			systemAdmin: false,
			roles: [{ groupId: G.b, areaId: AREA_B, role: 'lesen' }]
		});
	});
	it('ohne Rolle und ohne Admin-Gruppe kein Zugang', () => {
		expect(
			resolveEntraLogin({ ...base, groupIds: ['ffffffff-0000-0000-0000-000000000000'] })
		).toEqual({
			ok: false,
			reason: 'no_access'
		});
	});
	it('Admin-Gruppe reicht für den Zugang, gibt aber keine Bereichsrolle', () => {
		const r = resolveEntraLogin({ ...base, groupIds: [G.admin.toUpperCase()] });
		expect(r.ok && r.systemAdmin && r.roles.length === 0).toBe(true);
	});
	it('ohne eingestellte Admin-Gruppe gibt es keine Admins über Entra', () => {
		const r = resolveEntraLogin({ ...base, adminGroupId: null, groupIds: [G.admin, G.a] });
		expect(r.ok && !r.systemAdmin).toBe(true);
	});
	it('gesperrtes Konto und fehlende Adresse', () => {
		expect(resolveEntraLogin({ ...base, accountEnabled: false, groupIds: [G.a] })).toMatchObject({
			ok: false,
			reason: 'account_disabled'
		});
		expect(resolveEntraLogin({ ...base, email: 'kein-at', groupIds: [G.a] })).toMatchObject({
			ok: false,
			reason: 'no_email'
		});
	});
});
