/** Protokoll (0.64.0) mit echter Datenbank: Filter, Art, Suche, Blättern. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { artVon, textVon } from '../protokoll.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const ADA = '00000000-0000-4000-8000-0000000005a1';
const MAX = '00000000-0000-4000-8000-0000000005a2';
const A = '00000000-0000-4000-8000-0000000005b1';
const AKTIONEN = [
	'login.entra.success',
	'login.local.failed',
	'login.guest.throttled',
	'guest.setup.invalid',
	'logout',
	'sessions.ended',
	'emergency_access.setup',
	'role.granted',
	'roles.migrated',
	'role_mapping.deleted',
	'person.disabled',
	'guest.invited',
	'export.list',
	'beleg.created',
	'storage.labels_printed',
	'storage.carrier_stored',
	'item.created',
	'transport.done',
	'project.merged',
	'settings.logo',
	'area.created',
	'schedule.probe_requested',
	'push.subscribe'
];

describe.skipIf(!url)('Protokoll', () => {
	let P: typeof import('./protokoll.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('protokoll');
		P = await import('./protokoll.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source, system_admin) values
			(${ADA}, 'ada@example.com', 'Ada Admin', 'entra', true),
			(${MAX}, 'max@example.com', 'Max Muster', 'entra', false)`);
		for (const a of AKTIONEN)
			await db.execute(sql`insert into audit_log (category, action, actor_id, area_id, entity_type, entity_id, details)
				values ('admin', ${a}, ${ADA}, ${a.startsWith('item') ? A : null}, ${a === 'role.granted' ? 'person' : null},
					${a === 'role.granted' ? MAX : null}, ${a === 'role.granted' ? sql`'{"role":"bearbeiten","bis":"2027-01-31T22:59:59.000Z"}'::jsonb` : sql`null`})`);
		await db.execute(sql`insert into audit_log (category, action, details, at)
			values ('security', 'login.guest.failed', '{"mail":"gast-50%@example.org"}', now() - interval '40 days')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	const f = (p: Record<string, string>) => P.filterAus(new URLSearchParams(p));

	it('Art in SQL gleich wie in der Oberfläche', async () => {
		const r = await P.protokoll(f({ zeitraum: 'alle' }));
		for (const z of r.zeilen) expect(z.art, z.action).toBe(artVon(z.action));
		expect(r.proArt.fehlversuch).toBe(4);
		expect(r.gesamt).toBe(AKTIONEN.length + 1);
	});

	it('Filter: Art, Zeitraum, Bereich, Suche mit Platzhaltern wörtlich', async () => {
		expect((await P.protokoll(f({}))).gesamt).toBe(AKTIONEN.length);
		const rechte = await P.protokoll(f({ art: 'rechte' }));
		expect(rechte.zeilen.map((z) => z.action).sort()).toEqual(
			['person.disabled', 'role.granted', 'role_mapping.deleted', 'roles.migrated'].sort()
		);
		expect((await P.protokoll(f({ bereich: A }))).zeilen.map((z) => z.action)).toEqual([
			'item.created'
		]);
		// betroffene Person durchsuchbar
		const max = await P.protokoll(f({ q: 'Muster' }));
		expect(max.zeilen.map((z) => z.action)).toEqual(['role.granted']);
		expect(max.zeilen[0].ziel).toBe('Max Muster');
		// Mail eines Fehlversuchs, % wörtlich
		expect((await P.protokoll(f({ q: '50%', zeitraum: 'alle' }))).gesamt).toBe(1);
		expect((await P.protokoll(f({ q: '%', zeitraum: 'alle' }))).gesamt).toBe(1);
		// Nachprüfung: geerbte Namen, NUL, halbes Ersatzpaar
		expect(f({ zeitraum: 'constructor' }).zeitraum).toBe('7');
		expect(f({ zeitraum: '__proto__' }).zeitraum).toBe('7');
		expect(f({ q: '\u0000abc' }).q).toBe('abc');
		const lang = f({ q: 'a'.repeat(79) + '😀x' }).q;
		expect(Array.from(lang)).toHaveLength(80);
		expect(lang.endsWith('😀')).toBe(true);
		expect((await P.protokoll(f({ q: '\u0000abc' }))).gesamt).toBe(0);
		expect((await P.protokoll(f({ q: 'a'.repeat(79) + '😀' }))).gesamt).toBe(0);
		// Unsinn fällt auf Vorgaben zurück
		expect(f({ art: 'x', zeitraum: '9', bereich: 'abc', vor: '-1' })).toEqual({
			art: null,
			zeitraum: '7',
			bereich: null,
			q: '',
			vor: null
		});
	});

	it('Blättern über die Kennung', async () => {
		const erste = await P.protokoll(f({ zeitraum: 'alle' }));
		expect(erste.weitere).toBeNull();
		const ab = await P.protokoll({ ...f({ zeitraum: 'alle' }), vor: erste.zeilen[2].id });
		expect(ab.zeilen[0].id).toBe(erste.zeilen[3].id);
	});

	it('Klartext', () => {
		expect(
			textVon('role.granted', { role: 'bearbeiten', bis: '2027-01-31T22:59:59.000Z' }, 'Max Muster')
		).toBe('Rolle gegeben: Bearbeiten für Max Muster, bis 31.01.2027');
		expect(textVon('unbekannt.x', null, null)).toBe('unbekannt.x');
	});
});
