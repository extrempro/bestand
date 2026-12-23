/** Begriffe mit echter Datenbank: nur Bereichsverwaltung ändert, Bereichstrennung, Audit. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000e1';
const B = '00000000-0000-4000-8000-0000000000e2';
const P = {
	verwaltungA: '00000000-0000-4000-8000-0000000000f1',
	bearbeitenA: '00000000-0000-4000-8000-0000000000f2',
	verwaltungB: '00000000-0000-4000-8000-0000000000f3'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

function form(values: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(values)) f.set(k, v);
	return f;
}
const gueltig = {
	'teil-ein': 'Stück',
	'teil-mehr': 'Stücke',
	'teil-genus': 'n',
	'traeger-ein': 'Behälter',
	'traeger-mehr': 'Behälter',
	'traeger-genus': 'm',
	'aenderung-ein': 'Reparatur',
	'aenderung-mehr': 'Reparaturen',
	'aenderung-genus': 'f',
	'gruppe-ein': 'Satz',
	'gruppe-mehr': 'Sätze',
	'gruppe-genus': 'm'
};

describe.skipIf(!url)('Begriffe', () => {
	let S: typeof import('./begriffe.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('begriffe');
		S = await import('./begriffe.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltungA}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.bearbeitenA}, 'e@example.com', 'Max Muster', 'entra'),
				(${P.verwaltungB}, 'b@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltungA}, ${A}, 'verwaltung', 'g1'),
				(${P.bearbeitenA}, ${A}, 'bearbeiten', 'g2'),
				(${P.verwaltungB}, ${B}, 'verwaltung', 'g3')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('ohne Eintrag gelten die Standardbegriffe', async () => {
		const b = await S.loadBegriffe(P.verwaltungA, A);
		expect(b.teil.ein).toBe('Teil');
		expect(b.traeger.mehr).toBe('Träger');
	});

	it('Bereichsverwaltung speichert, Begriffe gelten nur im eigenen Bereich, Audit', async () => {
		expect(await S.saveBegriffe(who(P.verwaltungA), A, form(gueltig))).toEqual({ ok: true });
		const a = await S.loadBegriffe(P.bearbeitenA, A);
		expect(a.traeger).toEqual({ ein: 'Behälter', mehr: 'Behälter', genus: 'm' });
		expect(a.aenderung.genus).toBe('f');
		expect((await S.begriffeFuerBereich(A)).teil.ein).toBe('Stück');
		expect((await S.begriffeFuerBereich(B)).teil.ein).toBe('Teil');
		const log = await dbm.db.execute(
			sql`select count(*)::int as n from audit_log where action = 'area.terms' and area_id = ${A}`
		);
		expect((log[0] as { n: number }).n).toBe(1);
	});

	it('Bearbeiten und fremde Verwaltung dürfen nicht ändern', async () => {
		const r1 = await S.saveBegriffe(
			who(P.bearbeitenA),
			A,
			form({ ...gueltig, 'teil-ein': 'Ding' })
		);
		expect(r1.ok).toBe(false);
		const r2 = await S.saveBegriffe(
			who(P.verwaltungB),
			A,
			form({ ...gueltig, 'teil-ein': 'Ding' })
		);
		expect(r2.ok).toBe(false);
		expect((await S.begriffeFuerBereich(A)).teil.ein).toBe('Stück');
	});

	it('ungültige Wörter und fehlendes Geschlecht werden abgewiesen', async () => {
		for (const bad of ['<b>', 'a', 'x'.repeat(31), 'Zwei  Leer', '']) {
			const r = await S.saveBegriffe(who(P.verwaltungA), A, form({ ...gueltig, 'teil-ein': bad }));
			expect(r.ok, bad).toBe(false);
		}
		const g = await S.saveBegriffe(who(P.verwaltungA), A, form({ ...gueltig, 'teil-genus': 'x' }));
		expect(g.ok).toBe(false);
		expect((await S.begriffeFuerBereich(A)).teil.ein).toBe('Stück');
	});

	it('Projektbegriff gilt in allen Bereichen, mit Audit', async () => {
		const ok = await S.saveProjektBegriff(
			who(P.verwaltungA),
			form({ 'projekt-ein': 'Produktion', 'projekt-mehr': 'Produktionen', 'projekt-genus': 'f' })
		);
		expect(ok).toEqual({ ok: true });
		expect((await S.loadBegriffe(P.verwaltungB, B)).projekt.ein).toBe('Produktion');
		expect((await S.begriffeFuerBereich(A)).projekt.mehr).toBe('Produktionen');
		const bad = await S.saveProjektBegriff(
			who(P.verwaltungA),
			form({ 'projekt-ein': 'x', 'projekt-mehr': 'y', 'projekt-genus': 'f' })
		);
		expect(bad.ok).toBe(false);
		const log = await dbm.db.execute(
			sql`select count(*)::int as n from audit_log where action = 'settings.project_term'`
		);
		expect((log[0] as { n: number }).n).toBe(1);
	});
});
