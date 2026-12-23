/**
 * Bereichstrennung in PostgreSQL (Row Level Security) mit echter Datenbank.
 * Läuft nur mit TEST_DATABASE_URL (CI: Postgres-Dienst).
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
// In der CI nie still überspringen
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');
const A = {
	a: '00000000-0000-0000-0000-0000000000a1',
	b: '00000000-0000-0000-0000-0000000000a2',
	aus: '00000000-0000-0000-0000-0000000000a3'
};
const P = {
	leserA: '00000000-0000-0000-0000-0000000000b1',
	beide: '00000000-0000-0000-0000-0000000000b2',
	gesperrt: '00000000-0000-0000-0000-0000000000b3',
	ohne: '00000000-0000-0000-0000-0000000000b4'
};
const G = 'gruppe-test';

/** Drizzle verpackt Fehler der Datenbank; geprüft wird die eigentliche Meldung. */
async function denied(run: () => Promise<unknown>) {
	const err = await run().then(
		() => null,
		(e: unknown) => e
	);
	expect(err).toBeInstanceOf(Error);
	const cause = (err as Error & { cause?: Error }).cause;
	expect(`${(err as Error).message} ${cause?.message ?? ''}`).toMatch(/permission denied/);
}

describe.skipIf(!url)('Row Level Security', () => {
	let mod: typeof import('./index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./test-db.ts');
		await setupTestDatabase('rls');
		mod = await import('./index.ts');
		const { db } = mod;
		await db.execute(sql`
			insert into area (id, slug, name, active) values
				(${A.a}, 'bereich-a', 'Bereich A', true),
				(${A.b}, 'bereich-b', 'Bereich B', true),
				(${A.aus}, 'bereich-c', 'Bereich C', false)`);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source, status) values
				(${P.leserA}, 'a@example.com', 'Ina Beispiel', 'entra', 'active'),
				(${P.beide}, 'b@example.com', 'Max Muster', 'entra', 'active'),
				(${P.gesperrt}, 'c@example.com', 'Gesperrt', 'entra', 'disabled'),
				(${P.ohne}, 'd@example.com', 'Ohne Rolle', 'entra', 'active')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.leserA}, ${A.a}, 'lesen', ${G}),
				(${P.beide}, ${A.a}, 'bearbeiten', ${G}),
				(${P.beide}, ${A.b}, 'verwaltung', ${G}),
				(${P.beide}, ${A.aus}, 'verwaltung', ${G}),
				(${P.gesperrt}, ${A.a}, 'verwaltung', ${G})`);
	});

	afterAll(async () => {
		await mod?.closeDb();
	});

	const slugs = (personId: string) =>
		mod.scoped(personId, async (tx) =>
			(await tx.execute<{ slug: string }>(sql`select slug from area order by slug`)).map(
				(r) => r.slug
			)
		);

	it('jede Person sieht nur Bereiche mit eigener Rolle, keine inaktiven', async () => {
		expect(await slugs(P.leserA)).toEqual(['bereich-a']);
		expect(await slugs(P.beide)).toEqual(['bereich-a', 'bereich-b']);
		expect(await slugs(P.ohne)).toEqual([]);
	});

	it('gesperrte Personen sehen nichts', async () => {
		expect(await slugs(P.gesperrt)).toEqual([]);
	});

	it('ohne Person in der Transaktion nichts', async () => {
		const { appUrl } = mod;
		const postgres = (await import('postgres')).default;
		const raw = postgres(appUrl()!, { max: 1, onnotice: () => {} });
		try {
			expect(await raw`select slug from area`).toHaveLength(0);
		} finally {
			await raw.end();
		}
	});

	it('Rollen-Prüfung in der Datenbank', async () => {
		const may = (personId: string, area: string, roles: string) =>
			mod.scoped(personId, async (tx) => {
				const [r] = await tx.execute<{ ok: boolean }>(
					sql`select bestand_may(${area}::uuid, ${roles}::area_role[]) as ok`
				);
				return r.ok;
			});
		expect(await may(P.leserA, A.a, '{bearbeiten,verwaltung}')).toBe(false);
		expect(await may(P.beide, A.a, '{bearbeiten,verwaltung}')).toBe(true);
		expect(await may(P.beide, A.b, '{lesen}')).toBe(false);
	});

	it('App-Rolle hat keinen Zugriff auf Konten, Sitzungen, Rollen und Protokoll', async () => {
		for (const table of [
			'person',
			'local_credential',
			'session',
			'person_area_role',
			'area_role_mapping',
			'audit_log'
		]) {
			await denied(() =>
				mod.scoped(P.beide, (tx) => tx.execute(sql.raw(`select 1 from ${table} limit 1`)))
			);
		}
	});

	it('App-Rolle kann Bereiche nicht anlegen, ändern oder löschen', async () => {
		await denied(() =>
			mod.scoped(P.beide, (tx) =>
				tx.execute(sql`insert into area (slug, name) values ('neu', 'Neu')`)
			)
		);
		await denied(() => mod.scoped(P.beide, (tx) => tx.execute(sql`update area set name = 'x'`)));
		await denied(() => mod.scoped(P.beide, (tx) => tx.execute(sql`delete from area`)));
	});

	it('Person in der Transaktion geleert: nichts sichtbar', async () => {
		// Die Person setzt allein scoped(); ohne gültige Person passt keine Richtlinie
		const leer = await mod.scoped(P.leserA, async (tx) => {
			await tx.execute(sql`select set_config('app.person_id', '', true)`);
			return (await tx.execute(sql`select slug from area`)).length;
		});
		expect(leer).toBe(0);
	});

	it('0.49.0: Lese-Richtlinien über bestand_read_areas() – gleiche Regel wie bestand_may_read()', async () => {
		const { db } = mod;
		// je Bereich ein Eintrag, auch im inaktiven
		await db.execute(sql`
			insert into catalog_entry (area_id, catalog, label) values
				(${A.a}, 'place', 'Ort A'), (${A.b}, 'place', 'Ort B'), (${A.aus}, 'place', 'Ort C')`);
		const sichtbar = (personId: string) =>
			mod.scoped(personId, async (tx) =>
				(
					await tx.execute<{ label: string }>(sql`select label from catalog_entry order by label`)
				).map((r) => r.label)
			);
		expect(await sichtbar(P.leserA)).toEqual(['Ort A']);
		expect(await sichtbar(P.beide)).toEqual(['Ort A', 'Ort B']);
		expect(await sichtbar(P.ohne)).toEqual([]);
		expect(await sichtbar(P.gesperrt)).toEqual([]);
		// Funktion und alte Prüfung stimmen für jede Person und jeden Bereich überein
		for (const p of Object.values(P)) {
			for (const a of Object.values(A)) {
				const [r] = await mod.scoped(p, (tx) =>
					tx.execute<{ alt: boolean; neu: boolean }>(
						sql`select bestand_may_read(${a}::uuid) as alt, ${a}::uuid = any(bestand_read_areas()) as neu`
					)
				);
				expect(r.neu, `${p} / ${a}`).toBe(r.alt);
			}
		}
		// ohne Person in der Transaktion: leer
		const leer = await mod.scoped(P.beide, async (tx) => {
			await tx.execute(sql`select set_config('app.person_id', '', true)`);
			return (await tx.execute(sql`select 1 from catalog_entry`)).length;
		});
		expect(leer).toBe(0);
		// Rolle entzogen: sofort nichts mehr (keine zwischengespeicherte Liste über Transaktionen)
		await db.execute(sql`delete from person_area_role where person_id = ${P.leserA}`);
		expect(await sichtbar(P.leserA)).toEqual([]);
		await db.execute(
			sql`insert into person_area_role (person_id, area_id, role, group_id) values (${P.leserA}, ${A.a}, 'lesen', ${G})`
		);
		// keine Lese-Richtlinie prüft mehr je Zeile allein bestand_may_read(area_id)
		const [{ n }] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from pg_policies where qual = 'bestand_may_read(area_id)'`
		);
		expect(n).toBe(0);
		const [{ m }] = await db.execute<{ m: number }>(
			sql`select count(*)::int as m from pg_policies where qual like '%bestand_read_areas()%' and cmd = 'SELECT' and roles = '{bestand_app}'`
		);
		expect(m).toBe(8); // 0.53.0: tag_group; 0.66.0: 15 davon ohne Gäste (bestand_see_areas)
		const [{ k }] = await db.execute<{ k: number }>(
			sql`select count(*)::int as k from pg_policies where qual like '%bestand_see_areas()%' and cmd = 'SELECT' and roles = '{bestand_app}'`
		);
		expect(k).toBe(25); // 20 je Bereich (0.69.0: item_project; 0.70.0: repair_recipient, repair_order_recipient; 0.71.0: item_group, item_group_member), project, project_label, schedule_event; catalog_entry (Orte), file (nur Fotos von Teilen)
		// Schreiben mit RETURNING unter der neuen Leseregel: eigener Bereich ja, fremder nein
		const [neu] = await mod.scoped(P.beide, (tx) =>
			tx.execute<{ label: string }>(
				sql`insert into catalog_entry (area_id, catalog, label) values (${A.b}, 'place', 'Ort B2') returning label`
			)
		);
		expect(neu.label).toBe('Ort B2');
		// RLS lehnt die neue Zeile ab (row-level security)
		const fehler = await mod
			.scoped(P.leserA, (tx) =>
				tx.execute(
					sql`insert into catalog_entry (area_id, catalog, label) values (${A.b}, 'place', 'Ort X') returning label`
				)
			)
			.then(
				() => null,
				(e: Error & { cause?: Error }) => `${e.message} ${e.cause?.message ?? ''}`
			);
		expect(fehler).toMatch(/row-level security/);
		const geaendert = await mod.scoped(P.leserA, (tx) =>
			tx.execute(sql`update catalog_entry set label = 'neu' where area_id = ${A.b} returning id`)
		);
		expect(geaendert).toHaveLength(0);
	});

	it('App-Rolle darf im Schema nichts anlegen', async () => {
		await denied(() => mod.scoped(P.beide, (tx) => tx.execute(sql`create table boese (id int)`)));
	});
});
