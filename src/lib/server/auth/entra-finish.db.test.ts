/** Abschluss der Microsoft-Anmeldung und Verwaltung der Zuordnungen (TEST_DATABASE_URL). */
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
// In der CI nie still überspringen
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');
const ID = '11111111-2222-3333-4444-555555555555';
const GROUP_A = 'aaaaaaaa-0000-0000-0000-000000000001';
const GROUP_ADMIN = 'aaaaaaaa-0000-0000-0000-0000000000ad';
const OID = 'bbbbbbbb-0000-0000-0000-000000000001';

function graph(me: Record<string, unknown>, groups: string[]) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: string | URL) => {
			const u = String(input);
			if (u.includes('/me/transitiveMemberOf')) {
				return Response.json({ value: groups.map((id) => ({ id })) });
			}
			if (u.includes('/me?')) return Response.json(me);
			return new Response('nein', { status: 404 });
		})
	);
}

describe.skipIf(!url)('Anmeldung über Entra: Person und Rollen', () => {
	let finish: typeof import('./entra-finish.ts');
	let verwaltung: typeof import('../verwaltung.ts');
	let dbm: typeof import('../db/index.ts');
	let schema: typeof import('../db/schema.ts');
	let areaId: string;
	const actor = { personId: '', ip: '192.0.2.1' };

	beforeAll(async () => {
		process.env.ENTRA_TENANT_ID = ID;
		process.env.ENTRA_CLIENT_ID = ID;
		process.env.ENTRA_CLIENT_CERT_PATH = '/nicht/gebraucht.pem';
		process.env.ENTRA_ADMIN_GROUP_ID = GROUP_ADMIN;
		const { setupTestDatabase } = await import('../db/test-db.ts');
		await setupTestDatabase('entra');
		finish = await import('./entra-finish.ts');
		verwaltung = await import('../verwaltung.ts');
		dbm = await import('../db/index.ts');
		schema = await import('../db/schema.ts');
		const [admin] = await dbm.db
			.insert(schema.persons)
			.values({
				email: 'admin@example.com',
				displayName: 'Admin',
				authSource: 'local',
				systemAdmin: true
			})
			.returning({ id: schema.persons.id });
		actor.personId = admin.id;
		const r = await verwaltung.createArea({ name: 'Bereich A', slug: 'bereich-a' }, actor);
		if (!r.ok) throw new Error('Bereich nicht angelegt');
		areaId = r.id;
	});

	afterEach(() => vi.unstubAllGlobals());
	afterAll(async () => {
		await dbm?.closeDb();
	});

	const me = {
		id: OID,
		displayName: 'Ina Beispiel',
		mail: 'ina@example.com',
		userPrincipalName: 'ina@example.com'
	};

	it('ohne Zuordnung kein Zugang', async () => {
		graph(me, [GROUP_A]);
		expect(await finish.finishEntraLogin(OID, 'token')).toEqual({ ok: false, reason: 'no_access' });
	});

	it('Zuordnung anlegen: Person bekommt die Rolle bei der Anmeldung', async () => {
		expect(
			await verwaltung.createMapping(
				{ groupId: GROUP_A.toUpperCase(), areaId, role: 'bearbeiten' },
				actor
			)
		).toEqual({ ok: true });
		graph(me, [GROUP_A]);
		const r = await finish.finishEntraLogin(OID, 'token');
		expect(r).toMatchObject({ ok: true, created: true, systemAdmin: false, roleCount: 1 });
		const roles = await dbm.db.select().from(schema.personAreaRoles);
		expect(roles).toEqual([
			expect.objectContaining({ areaId, role: 'bearbeiten', groupId: GROUP_A })
		]);
	});

	it('doppelte und ungültige Zuordnungen werden abgelehnt', async () => {
		expect(
			await verwaltung.createMapping({ groupId: GROUP_A, areaId, role: 'bearbeiten' }, actor)
		).toMatchObject({ ok: false });
		expect(
			await verwaltung.createMapping({ groupId: 'keine-guid', areaId, role: 'bearbeiten' }, actor)
		).toMatchObject({ ok: false, errors: { groupId: expect.any(String) } });
		expect(
			await verwaltung.createMapping({ groupId: GROUP_A, areaId, role: 'chef' }, actor)
		).toMatchObject({ ok: false, errors: { role: expect.any(String) } });
		expect(
			await verwaltung.createMapping({ groupId: GROUP_A, areaId: ID, role: 'lesen' }, actor)
		).toMatchObject({ ok: false, errors: { areaId: expect.any(String) } });
	});

	it('Gruppen ändern sich: Rollen werden bei der Anmeldung neu gesetzt, Admin aus der Admin-Gruppe', async () => {
		graph(me, [GROUP_ADMIN]);
		const r = await finish.finishEntraLogin(OID, 'token');
		expect(r).toMatchObject({ ok: true, created: false, systemAdmin: true, roleCount: 0 });
		expect(await dbm.db.select().from(schema.personAreaRoles)).toHaveLength(0);
	});

	it('Zuordnung entfernen beendet die Rolle sofort', async () => {
		graph(me, [GROUP_A]);
		await finish.finishEntraLogin(OID, 'token');
		expect(await dbm.db.select().from(schema.personAreaRoles)).toHaveLength(1);
		const [m] = await verwaltung.listMappings();
		expect(await verwaltung.deleteMapping(m.id, actor)).toBe(true);
		expect(await dbm.db.select().from(schema.personAreaRoles)).toHaveLength(0);
		expect(await verwaltung.deleteMapping(m.id, actor)).toBe(false);
		const log = await verwaltung.listAudit();
		expect(log.map((l) => l.action)).toContain('role_mapping.deleted');
	});

	it('in der App vergebene Rolle (0.60.0): Zugang ohne Gruppe, bleibt bei der Anmeldung', async () => {
		const [p] = await dbm.db
			.select({ id: schema.persons.id })
			.from(schema.persons)
			.where(eq(schema.persons.entraOid, OID));
		await dbm.db.insert(schema.personAreaRoles).values({
			personId: p.id,
			areaId,
			role: 'lesen',
			groupId: schema.APP_GRANT,
			grantedAt: new Date()
		});
		graph(me, []);
		expect(await finish.finishEntraLogin(OID, 'token')).toMatchObject({ ok: true, roleCount: 0 });
		expect(await dbm.db.select().from(schema.personAreaRoles)).toEqual([
			expect.objectContaining({ role: 'lesen', groupId: 'app' })
		]);
		// abgelaufen: kein Zugang mehr
		await dbm.db
			.update(schema.personAreaRoles)
			.set({ validUntil: new Date(Date.now() - 60_000) })
			.where(eq(schema.personAreaRoles.personId, p.id));
		expect(await finish.finishEntraLogin(OID, 'token')).toEqual({ ok: false, reason: 'no_access' });
		await dbm.db.delete(schema.personAreaRoles).where(eq(schema.personAreaRoles.personId, p.id));
	});

	it('andere Objekt-ID von Graph als im Token: abgelehnt', async () => {
		graph({ ...me, id: 'cccccccc-0000-0000-0000-000000000000' }, [GROUP_ADMIN]);
		expect(await finish.finishEntraLogin(OID, 'token')).toMatchObject({
			ok: false,
			cause: 'oid_mismatch'
		});
	});

	it('gleiche Adresse wie ein anderes Konto: nicht verknüpfen', async () => {
		graph({ ...me, id: 'dddddddd-0000-0000-0000-000000000000', mail: 'ADMIN@example.com' }, [
			GROUP_ADMIN
		]);
		expect(await finish.finishEntraLogin('dddddddd-0000-0000-0000-000000000000', 'token')).toEqual({
			ok: false,
			reason: 'conflict'
		});
	});

	it('Adresse wechselt auf die eines anderen Kontos: abgelehnt statt Fehler', async () => {
		graph({ ...me, mail: 'admin@example.com' }, [GROUP_ADMIN]);
		expect(await finish.finishEntraLogin(OID, 'token')).toEqual({ ok: false, reason: 'conflict' });
	});

	it('gesperrte Person meldet nicht an', async () => {
		await dbm.db
			.update(schema.persons)
			.set({ status: 'disabled' })
			.where(eq(schema.persons.entraOid, OID));
		graph(me, [GROUP_ADMIN]);
		expect(await finish.finishEntraLogin(OID, 'token')).toEqual({
			ok: false,
			reason: 'account_disabled'
		});
	});

	it('Graph nicht erreichbar: abgelehnt ohne Details', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('', { status: 503 }))
		);
		expect(await finish.finishEntraLogin(OID, 'token')).toMatchObject({
			ok: false,
			reason: 'failed',
			cause: 'graph'
		});
	});

	it('Bereiche: Kurzname eindeutig und geprüft', async () => {
		expect(
			await verwaltung.createArea({ name: 'Doppelt', slug: 'bereich-a' }, actor)
		).toMatchObject({ ok: false });
		expect(await verwaltung.createArea({ name: 'X', slug: '../a' }, actor)).toMatchObject({
			ok: false,
			errors: { name: expect.any(String), slug: expect.any(String) }
		});
	});
});
