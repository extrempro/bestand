/** Schlagworte mit Gruppen und Vorschlägen (0.53.0): Rechte, Bereichstrennung, Zusammenführen, Filter. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000001a1';
const B = '00000000-0000-4000-8000-0000000001a2';
const P = {
	verwaltung: '00000000-0000-4000-8000-0000000001c1',
	bearbeiten: '00000000-0000-4000-8000-0000000001c2',
	leser: '00000000-0000-4000-8000-0000000001c3',
	fremd: '00000000-0000-4000-8000-0000000001c4'
};
const TYP = '00000000-0000-4000-8000-0000000001d1';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe.skipIf(!url)('Schlagworte', () => {
	let S: typeof import('./schlagworte.ts');
	let T: typeof import('./teile.ts');
	let dbm: typeof import('./db/index.ts');
	const ids: Record<string, string> = {};

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('schlagworte');
		S = await import('./schlagworte.ts');
		T = await import('./teile.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name, profiles) values (${A}, 'bereich-a', 'Bereich A', '{}'), (${B}, 'bereich-b', 'Bereich B', '{}')`
		);
		await db.execute(sql`
			insert into person (id, email, display_name, auth_source) values
				(${P.verwaltung}, 'v@example.com', 'Ina Beispiel', 'entra'),
				(${P.bearbeiten}, 'b@example.com', 'Max Muster', 'entra'),
				(${P.leser}, 'l@example.com', 'Lea Leser', 'entra'),
				(${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra')`);
		await db.execute(sql`
			insert into person_area_role (person_id, area_id, role, group_id) values
				(${P.verwaltung}, ${A}, 'verwaltung', 'g1'),
				(${P.bearbeiten}, ${A}, 'bearbeiten', 'g2'),
				(${P.leser}, ${A}, 'lesen', 'g3'),
				(${P.fremd}, ${B}, 'verwaltung', 'g4')`);
		await db.execute(sql`
			insert into item_type (id, area_id, name, size_kind, code_prefix, code_separator, code_digits) values
				(${TYP}, ${A}, 'Teil', 'none', 'TL', '-', 4)`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	const neuesTeil = async (titel: string, tagIds: string[]) => {
		const r = await T.createItem(who(P.bearbeiten), A, TYP, '', {
			title: titel,
			size: '',
			condition: 'good',
			status: 'stock',
			value: '',
			origin: '',
			weight: '',
			tagIds,
			checkId: '',
			place: '',
			note: '',
			attr: () => ''
		});
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		return r.id;
	};

	it('Gruppen: nur Verwaltung, eindeutige Namen, Reihenfolge, fremder Bereich nichts', async () => {
		expect((await S.createGroup(who(P.verwaltung), A, 'Stil')).ok).toBe(true);
		expect((await S.createGroup(who(P.verwaltung), A, 'Einsatz')).ok).toBe(true);
		expect(await S.createGroup(who(P.verwaltung), A, 'stil')).toMatchObject({ ok: false });
		await expect(S.createGroup(who(P.bearbeiten), A, 'Raum')).rejects.toThrow();
		await expect(S.createGroup(who(P.fremd), A, 'Raum')).rejects.toThrow();
		const { groups } = await S.loadTagAdmin(P.verwaltung, A);
		expect(groups.map((g) => g.name)).toEqual(['Stil', 'Einsatz']);
		ids.stil = groups[0].id;
		ids.einsatz = groups[1].id;
		expect((await S.moveGroup(who(P.verwaltung), A, ids.einsatz, 'hoch')).ok).toBe(true);
		expect((await S.loadTagAdmin(P.verwaltung, A)).groups.map((g) => g.name)).toEqual([
			'Einsatz',
			'Stil'
		]);
		expect((await S.loadTagAdmin(P.fremd, A)).groups).toEqual([]);
		expect((await S.renameGroup(who(P.fremd), B, ids.stil, 'X')).ok).toBe(false);
	});

	it('Verwaltung legt an (mit Gruppe), Bearbeiten schlägt vor; gleiche kommen zurück', async () => {
		const a = await S.addTag(who(P.verwaltung), A, 'klassisch', {
			proposal: false,
			groupId: ids.stil
		});
		expect(a).toMatchObject({ ok: true, existing: false });
		if (a.ok) ids.klassisch = a.id;
		const v = await S.addTag(who(P.bearbeiten), A, ' Holz-Optik ', { proposal: true });
		expect(v).toMatchObject({ ok: true, existing: false, label: 'Holz-Optik' });
		if (v.ok) ids.holz = v.id;
		// gleiche Vergleichsform: vorhandenes zurück, kein zweiter Eintrag
		expect(await S.addTag(who(P.bearbeiten), A, 'holzoptik', { proposal: true })).toMatchObject({
			ok: true,
			existing: true,
			id: ids.holz
		});
		expect(await S.addTag(who(P.bearbeiten), A, 'KLASSISCH', { proposal: true })).toMatchObject({
			existing: true,
			id: ids.klassisch
		});
		const { tags } = await S.loadTagAdmin(P.verwaltung, A);
		expect(tags.find((t) => t.id === ids.holz)).toMatchObject({ proposed: true, groupId: null });
		// fremde Gruppe beim Anlegen: abgelehnt
		const [gB] = await dbm.db.execute<{ id: string }>(
			sql`insert into tag_group (area_id, name) values (${B}, 'Fremd') returning id`
		);
		expect(
			await S.addTag(who(P.verwaltung), A, 'xyz', { proposal: false, groupId: gB.id })
		).toMatchObject({ ok: false });
	});

	it('Datenbank: Vorschlag nur als eigener, ohne Gruppe; Lesen und fremder Bereich nicht', async () => {
		const ins = (person: string, area: string, extra: string) =>
			dbm
				.scoped(person, (tx) =>
					tx.execute(
						sql.raw(
							`insert into catalog_entry (area_id, catalog, label, proposed, proposed_by, group_id) values ('${area}', 'tag', 'Test ${Math.random()}', ${extra})`
						)
					)
				)
				.catch((e: unknown) => {
					// drizzle verpackt den Datenbankfehler; der Grund steht in cause
					throw new Error(String((e as { cause?: { message?: string } }).cause?.message ?? e));
				});
		// Bearbeiten: Vorschlag ohne proposed, mit fremder Person oder mit Gruppe abgelehnt
		await expect(ins(P.bearbeiten, A, `false, null, null`)).rejects.toThrow(/row-level security/);
		await expect(ins(P.bearbeiten, A, `true, '${P.verwaltung}', null`)).rejects.toThrow(
			/row-level security/
		);
		await expect(ins(P.bearbeiten, A, `true, '${P.bearbeiten}', '${ids.stil}'`)).rejects.toThrow(
			/row-level security/
		);
		await expect(ins(P.leser, A, `true, '${P.leser}', null`)).rejects.toThrow(/row-level security/);
		await expect(ins(P.fremd, A, `false, null, null`)).rejects.toThrow(/row-level security/);
		// Bearbeiten darf Schlagworte nicht ändern (Gruppe, Übernahme)
		const r = await dbm.scoped(P.bearbeiten, (tx) =>
			tx.execute(sql`update catalog_entry set proposed = false where id = ${ids.holz} returning id`)
		);
		expect(r).toHaveLength(0);
		// Gruppen aus einem anderen Bereich: Fremdschlüssel (Bereich gehört dazu)
		const [gB] = await dbm.db.execute<{ id: string }>(
			sql`select id from tag_group where area_id = ${B} limit 1`
		);
		await expect(
			dbm.db.execute(sql`update catalog_entry set group_id = ${gB.id} where id = ${ids.klassisch}`)
		).rejects.toThrow();
	});

	it('Übernehmen, Zählen, Filter mit mehreren, Zusammenführen ohne Doppelte', async () => {
		expect(
			(
				await S.updateTag(who(P.verwaltung), A, ids.holz, {
					label: 'Holzoptik',
					groupId: ids.stil,
					active: true
				})
			).ok
		).toBe(true);
		expect(
			(
				await S.updateTag(who(P.bearbeiten), A, ids.holz, {
					label: 'X',
					groupId: '',
					active: true
				})
			).ok
		).toBe(false);
		const innen = await S.addTag(who(P.verwaltung), A, 'Innen', {
			proposal: false,
			groupId: ids.einsatz
		});
		if (!innen.ok) throw new Error();
		ids.innen = innen.id;
		const t1 = await neuesTeil('Eins', [ids.klassisch, ids.innen]);
		await neuesTeil('Zwei', [ids.holz, ids.klassisch]);
		await neuesTeil('Drei', [ids.holz]);
		const zahl = async (id: string) =>
			(await S.loadTagAdmin(P.verwaltung, A)).tags.find((t) => t.id === id)?.uses;
		expect(await zahl(ids.klassisch)).toBe(2);
		expect(await zahl(ids.holz)).toBe(2);
		// Formularkontext mit Gruppen und Gruppenname
		const ctx = await T.formContext(P.leser, A);
		expect(ctx.groups.map((g) => g.name)).toEqual(['Einsatz', 'Stil']);
		expect(ctx.tags.find((t) => t.id === ids.holz)).toMatchObject({ gruppe: 'Stil', uses: 2 });
		// Filter: alle gewählten müssen zutreffen
		const f = T.filterFromParams(
			new URLSearchParams(`tag=${ids.klassisch}&tag=${ids.innen}&tag=${ids.klassisch}&tag=kaputt`)
		);
		expect(f.tagIds).toEqual([ids.klassisch, ids.innen]);
		const liste = await T.listItems(P.leser, A, f);
		expect(liste.rows.map((r) => r.id)).toEqual([t1]);
		// zusammenführen: Holzoptik → klassisch; „Zwei“ hat dann nur einmal klassisch
		expect((await S.mergeTag(who(P.bearbeiten), A, ids.holz, ids.klassisch)).ok).toBe(false);
		expect((await S.mergeTag(who(P.fremd), A, ids.holz, ids.klassisch)).ok).toBe(false);
		const m = await S.mergeTag(who(P.verwaltung), A, ids.holz, ids.klassisch);
		expect(m).toMatchObject({ ok: true, teile: 2 });
		const [zwei] = await dbm.db.execute<{ tag_ids: string[] }>(
			sql`select tag_ids from item where title = 'Zwei'`
		);
		expect(zwei.tag_ids).toEqual([ids.klassisch]);
		expect(await zahl(ids.klassisch)).toBe(3);
		const { tags } = await S.loadTagAdmin(P.verwaltung, A);
		expect(tags.find((t) => t.id === ids.holz)).toMatchObject({ active: false, proposed: false });
		// ausgeblendetes mit gleichem Namen: nicht neu, Hinweis
		expect(await S.addTag(who(P.bearbeiten), A, 'Holzoptik', { proposal: true })).toMatchObject({
			ok: false
		});
	});

	it('Gruppe löschen: Schlagworte bleiben ohne Gruppe', async () => {
		expect((await S.deleteGroup(who(P.verwaltung), A, ids.einsatz)).ok).toBe(true);
		const { groups, tags } = await S.loadTagAdmin(P.verwaltung, A);
		expect(groups.map((g) => g.name)).toEqual(['Stil']);
		expect(tags.find((t) => t.id === ids.innen)).toMatchObject({ groupId: null, active: true });
		expect((await S.deleteGroup(who(P.bearbeiten), A, ids.stil)).ok).toBe(false);
	});

	it('Nachprüfung: parallele Gruppen über der Grenze, offene Vorschläge begrenzt, Ausgeblendete zählen nicht', async () => {
		// F2: 40 parallele Anfragen ergeben höchstens MAX_GROUPS Gruppen
		await Promise.all(
			Array.from({ length: 40 }, (_, i) => S.createGroup(who(P.fremd), B, `Par ${i}`))
		);
		const [{ n }] = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from tag_group where area_id = ${B}`
		);
		expect(n).toBe(S.MAX_GROUPS);
		// F1: offene Vorschläge je Bereich begrenzt
		S.proposeLimiter.reset(P.bearbeiten);
		const offen = await dbm.db.execute<{ n: number }>(
			sql`select count(*)::int as n from catalog_entry where area_id = ${A} and catalog = 'tag' and proposed and active`
		);
		const frei = S.MAX_OPEN_PROPOSALS - offen[0].n;
		await dbm.db.execute(sql`
			insert into catalog_entry (area_id, catalog, label, proposed, proposed_by)
			select ${A}, 'tag', 'Offen ' || g, true, ${P.bearbeiten}::uuid from generate_series(1, ${frei}) g`);
		const zuviel = await S.addTag(who(P.bearbeiten), A, 'Noch einer', { proposal: true });
		expect(zuviel).toMatchObject({ ok: false });
		// Ausblenden gibt Platz frei
		await dbm.db.execute(
			sql`update catalog_entry set active = false where area_id = ${A} and label like 'Offen %'`
		);
		S.proposeLimiter.reset(P.bearbeiten);
		expect(await S.addTag(who(P.bearbeiten), A, 'Noch einer', { proposal: true })).toMatchObject({
			ok: true
		});
	});
});
