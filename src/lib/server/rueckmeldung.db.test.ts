/** Rückmeldungen mit echter Datenbank: Prüfung, Hinweis an System-Admins, kein Zugriff der App-Rolle, Löschfrist. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const P = {
	ina: '00000000-0000-4000-8000-0000000000c1',
	ada: '00000000-0000-4000-8000-0000000000c2',
	alt: '00000000-0000-4000-8000-0000000000c3'
};
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

describe.skipIf(!url)('Rückmeldungen', () => {
	let R: typeof import('./rueckmeldung.ts');
	let dbm: typeof import('./db/index.ts');
	const hinweise = async (personId: string) =>
		(
			await dbm.db.execute(sql`select label, link from notification where person_id = ${personId}`)
		).map((r) => ({ ...r }));

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('rueckmeldung');
		R = await import('./rueckmeldung.ts');
		dbm = await import('./db/index.ts');
		await dbm.db
			.execute(sql`insert into person (id, email, display_name, auth_source, system_admin, status) values
			(${P.ina}, 'ina@example.com', 'Ina Beispiel', 'entra', false, 'active'),
			(${P.ada}, 'ada@example.com', 'Ada Admin', 'entra', true, 'active'),
			(${P.alt}, 'alt@example.com', 'Alt Admin', 'entra', true, 'disabled')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('prüft Art und Text; Seite nur als eigener Pfad', async () => {
		expect(R.validate({ kind: 'lob', text: 'Hallo Welt', page: null }).kind).toBeTruthy();
		expect(R.validate({ kind: 'idee', text: '  a ', page: null }).text).toBeTruthy();
		expect(R.validate({ kind: 'idee', text: 'x'.repeat(2001), page: null }).text).toBeTruthy();
		// Steuerzeichen: abgelehnt statt 500; Zeilenumbruch und Tab erlaubt
		expect(R.validate({ kind: 'idee', text: 'Pr\u0000ufer', page: null }).text).toBeTruthy();
		expect(R.validate({ kind: 'idee', text: 'Zeile\n\tzwei', page: null })).toEqual({});
		// Länge in Zeichen wie die Datenbank: ein Emoji zählt als eins
		expect(R.validate({ kind: 'idee', text: '😀a', page: null }).text).toBeTruthy();
		expect(R.validate({ kind: 'idee', text: '😀'.repeat(2000), page: null })).toEqual({});
		expect(R.cleanPage('/bereich/bereich-a/teile')).toBe('/bereich/bereich-a/teile');
		for (const bad of [
			'//example.com',
			'https://example.com/',
			'/a/../b',
			'/a?b=1',
			'/a\nb',
			'javascript:x',
			'/.//example.com',
			'/a//b',
			'/\\example.com',
			'/\texample.com'
		])
			expect(R.cleanPage(bad)).toBeNull();
		const r = await R.createFeedback({ kind: 'lob', text: 'Hallo', page: null }, P.ina, '1.0.0');
		expect(r.ok).toBe(false);
	});

	it('speichert mit Name und Seite; Hinweis nur an aktive System-Admins, ohne Inhalt', async () => {
		const r = await R.createFeedback(
			{ kind: 'fehler', text: '  Knopf geht nicht  ', page: '//example.com' },
			P.ina,
			'1.2.3'
		);
		expect(r.ok).toBe(true);
		const [f] = await R.listFeedback();
		expect(f).toMatchObject({
			kind: 'fehler',
			text: 'Knopf geht nicht',
			page: null,
			name: 'Ina Beispiel',
			appVersion: '1.2.3',
			doneAt: null
		});
		expect(await hinweise(P.ada)).toEqual([
			{ label: 'Neue Rückmeldung', link: '/verwaltung/rueckmeldungen' }
		]);
		expect(await hinweise(P.alt)).toEqual([]);
		expect(await hinweise(P.ina)).toEqual([]);
		// eigene Rückmeldung eines Admins: kein Hinweis an sich selbst
		await R.createFeedback(
			{ kind: 'idee', text: 'Eigene Idee', page: '/neuigkeiten' },
			P.ada,
			'1.2.3'
		);
		expect((await hinweise(P.ada)).length).toBe(1);
		// weitere Rückmeldungen frischen den ungelesenen Hinweis nicht auf (kein Push je Rückmeldung)
		await dbm.db.execute(
			sql`update notification set push_pending = false where person_id = ${P.ada}`
		);
		await R.createFeedback({ kind: 'idee', text: 'Noch eine Idee', page: null }, P.ina, '1.2.3');
		const [n] = await dbm.db.execute(
			sql`select push_pending from notification where person_id = ${P.ada}`
		);
		expect(n.push_pending).toBe(false);
		expect(await R.countOpen()).toBe(3);
	});

	it('App-Rolle hat keinen Zugriff', async () => {
		const code = (p: Promise<unknown>) =>
			p.then(
				() => 'ok',
				(e: { cause?: { code?: string } }) => e.cause?.code
			);
		expect(
			await code(dbm.scoped(P.ina, (tx) => tx.execute(sql`select count(*) from feedback`)))
		).toBe('42501');
		expect(
			await code(
				dbm.scoped(P.ina, (tx) =>
					tx.execute(
						sql`insert into feedback (kind, text, app_version) values ('idee', 'abc', '1')`
					)
				)
			)
		).toBe('42501');
		// Prüfregel der Datenbank: keine doppelten Schrägstriche in der Seite
		expect(
			await code(
				dbm.db.execute(
					sql`insert into feedback (kind, text, app_version, page) values ('idee', 'abc', '1', '/.//x')`
				)
			)
		).toBe('23514');
	});

	it('erledigt, wieder offen, löschen mit Protokoll; unbekannte ID ohne Wirkung', async () => {
		const [f] = await R.listFeedback();
		expect(await R.setDone(f.id, true)).toBe(true);
		const [nachher] = (await R.listFeedback()).filter((x) => x.id === f.id);
		expect(nachher.doneAt).not.toBeNull();
		expect(await R.setDone(f.id, false)).toBe(true);
		expect(await R.setDone('kein-uuid', true)).toBe(false);
		expect(await R.setDone('00000000-0000-4000-8000-000000000099', true)).toBe(false);
		expect(await R.deleteFeedback(f.id, who(P.ada))).toBe(true);
		expect(await R.deleteFeedback(f.id, who(P.ada))).toBe(false);
		const log = await dbm.db.execute(
			sql`select actor_id, entity_id from audit_log where action = 'feedback.delete'`
		);
		expect(log.map((r) => ({ ...r }))).toEqual([{ actor_id: P.ada, entity_id: f.id }]);
	});

	it('Löschfrist: nur Erledigte, die älter als 90 Tage sind', async () => {
		await dbm.db.execute(sql`delete from feedback`);
		await R.createFeedback({ kind: 'idee', text: 'offen und alt', page: null }, P.ina, '1');
		await R.createFeedback({ kind: 'idee', text: 'erledigt und alt', page: null }, P.ina, '1');
		await R.createFeedback({ kind: 'idee', text: 'erledigt und neu', page: null }, P.ina, '1');
		await dbm.db.execute(
			sql`update feedback set created_at = now() - interval '200 days', done_at = now() - interval '91 days' where text = 'erledigt und alt'`
		);
		await dbm.db.execute(
			sql`update feedback set done_at = now() - interval '89 days' where text = 'erledigt und neu'`
		);
		await dbm.db.execute(
			sql`update feedback set created_at = now() - interval '400 days' where text = 'offen und alt'`
		);
		expect(await R.deleteOldFeedback()).toBe(1);
		expect((await R.listFeedback()).map((f) => f.text).sort()).toEqual([
			'erledigt und neu',
			'offen und alt'
		]);
	});

	it('Person gelöscht: Rückmeldung bleibt ohne Namen', async () => {
		await dbm.db.execute(sql`delete from person where id = ${P.ina}`);
		expect((await R.listFeedback()).every((f) => f.name === null)).toBe(true);
	});
});
