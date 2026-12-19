/** Transporte und Benachrichtigungen mit echter Datenbank: Abläufe, Rechte, Trigger, Bereichstrennung. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TransportInput } from './transporte.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = { id: '00000000-0000-4000-8000-0000000000a1', slug: 'bereich-a' };
const B = { id: '00000000-0000-4000-8000-0000000000a2', slug: 'bereich-b' };
const P = {
	req: '00000000-0000-4000-8000-0000000000c1',
	tr: '00000000-0000-4000-8000-0000000000c2',
	les: '00000000-0000-4000-8000-0000000000c3',
	verw: '00000000-0000-4000-8000-0000000000c4',
	fremd: '00000000-0000-4000-8000-0000000000c5',
	req2: '00000000-0000-4000-8000-0000000000c6'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const CT = '00000000-0000-4000-8000-0000000000f2';
const ORT = '00000000-0000-4000-8000-0000000000e1';
const ORT_B = '00000000-0000-4000-8000-0000000000e2';
const who = (personId: string) => ({ personId, ip: '192.0.2.1' });

function input(over: Partial<TransportInput> = {}): TransportInput {
	return {
		codes: ['WG-0001', 'TL-0001'],
		target: 'place',
		placeId: ORT,
		date: '2027-03-10',
		time: '09:00',
		endDate: '',
		endTime: '',
		projectId: '',
		note: 'Bitte vorsichtig',
		...over
	};
}

/** Meldung der Datenbank hinter einem Fehler der Abfrage */
async function dbFehler(p: Promise<unknown>): Promise<string> {
	try {
		await p;
		return '';
	} catch (e) {
		return String((e as { cause?: { message?: string } }).cause?.message ?? e);
	}
}

describe.skipIf(!url)('Transporte', () => {
	let T: typeof import('./transporte.ts');
	let N: typeof import('./benachrichtigungen.ts');
	let L: typeof import('./lager.ts');
	let dbm: typeof import('./db/index.ts');
	const notes = async (personId: string) =>
		(await dbm.db.execute(
			sql`select label, link, read_at from notification where person_id = ${personId} order by id`
		)) as unknown as { label: string; link: string; read_at: Date | null }[];

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('transporte');
		T = await import('./transporte.ts');
		N = await import('./benachrichtigungen.ts');
		L = await import('./lager.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A.id}, 'bereich-a', 'Bereich A'), (${B.id}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.req}, 'r@example.com', 'Ina Beispiel', 'entra'), (${P.tr}, 't@example.com', 'Max Muster', 'entra'),
			(${P.les}, 'l@example.com', 'Lea Lesend', 'entra'), (${P.verw}, 'v@example.com', 'Eva Verwaltung', 'entra'),
			(${P.fremd}, 'f@example.com', 'Ben Beispiel', 'entra'), (${P.req2}, 'r2@example.com', 'Tom Zweit', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.req}, ${A.id}, 'bearbeiten', 'g1'), (${P.tr}, ${A.id}, 'transport', 'g2'), (${P.les}, ${A.id}, 'lesen', 'g3'),
			(${P.verw}, ${A.id}, 'verwaltung', 'g4'), (${P.fremd}, ${B.id}, 'verwaltung', 'g5'), (${P.req2}, ${A.id}, 'bearbeiten', 'g1')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A.id}, 'Teil', 'none', 'TL')`
		);
		await db.execute(
			sql`insert into carrier_type (id, area_id, name, size_halves) values (${CT}, ${A.id}, 'Wagen', 2)`
		);
		await db.execute(sql`insert into catalog_entry (id, area_id, catalog, label) values
			(${ORT}, ${A.id}, 'place', 'Ort 1'), (${ORT_B}, ${B.id}, 'place', 'Ort B')`);
		await db.execute(sql`insert into location (id, area_id, kind, label, search_key) values
			('00000000-0000-4000-8000-0000000000b1', ${A.id}, 'block', 'Block 1', 'BLOCK1')`);
		await db.execute(sql`insert into location (area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind) values
			(${A.id}, 'slot', '00000000-0000-4000-8000-0000000000b1', '01 A 01', '1A1', 1, 1, 1, 2, 'carrier')`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, slot_id) values
			(${A.id}, 'WG-0001', 'WG1', ${CT}, (select id from location where search_key = '1A1'))`);
		await db.execute(sql`insert into carrier (area_id, code, search_key, carrier_type_id, active) values
			(${A.id}, 'WG-0009', 'WG9', ${CT}, false)`);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, carrier_id) values
			(${A.id}, ${TYP}, 'TL-0001', 'TL1', 'Teil eins', (select id from carrier where code = 'WG-0001'))`);
		await db.execute(sql`insert into item (area_id, item_type_id, code, search_key, title, status) values
			(${A.id}, ${TYP}, 'TL-0002', 'TL2', 'Teil zwei', 'retired')`);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	let id = '';

	it('Anfrage mit Träger und Teil: Nummer, Herkunft, Verlauf, Hinweis an Transport (ohne Namen)', async () => {
		const r = await T.createTransport(who(P.req), A, input());
		expect(r).toMatchObject({ ok: true, number: 1 });
		if (!r.ok) return;
		id = r.id;
		const t = (await T.getTransport(P.tr, A.id, id, true))!;
		expect(t.status).toBe('requested');
		expect(t.requester).toBe('Ina Beispiel');
		expect(t.place).toBe('Ort 1');
		expect(t.lines.map((l) => [l.code, l.fromLabel])).toEqual([
			['TL-0001', 'auf WG-0001'],
			['WG-0001', 'Fach 01 A 01']
		]);
		expect(t.startsAt.toISOString()).toBe('2027-03-10T08:00:00.000Z');
		expect(t.events.map((e) => e.kind)).toEqual(['requested']);
		const n = await notes(P.tr);
		expect(n).toEqual([
			{
				label: 'Neue Anfrage: Transport 1',
				link: `/bereich/bereich-a/transporte/${id}`,
				read_at: null
			}
		]);
		expect(await notes(P.req)).toEqual([]);
		expect(await notes(P.les)).toEqual([]);
		// Träger-Liste nennt den offenen Transport (kleinste Nummer), fremder Bereich sieht nichts
		const wg = async (person: string) =>
			(await L.listCarriers(person, A.id, { q: 'WG-0001' })).find((c) => c.code === 'WG-0001');
		expect((await wg(P.les))!.transport).toBe(1);
		expect(await wg(P.fremd)).toBeUndefined();
		expect(await T.createTransport(who(P.req), A, input({ codes: ['WG-0001'] }))).toMatchObject({
			ok: true,
			number: 2
		});
	});

	it('Ungültige Eingaben: unbekannt, ausgesondert, ausgemustert, fremder Ort, Datum, Zeitraum', async () => {
		const err = async (over: Partial<TransportInput>) => {
			const r = await T.createTransport(who(P.req), A, input(over));
			expect(r.ok).toBe(false);
			return r.ok ? {} : r.errors;
		};
		expect((await err({ codes: ['XX-1'] })).kennungen).toMatch(/Nicht gefunden/);
		expect((await err({ codes: ['TL-0002'] })).kennungen).toMatch(/ausgesondert/);
		expect((await err({ codes: ['WG-0009'] })).kennungen).toMatch(/ausgemustert/);
		expect((await err({ codes: [] })).kennungen).toBeTruthy();
		expect((await err({ codes: ["'; drop table transport; --"] })).kennungen).toMatch(
			/Nicht gefunden/
		);
		expect((await err({ placeId: ORT_B })).ziel).toBe('Unbekannter Ort.');
		expect((await err({ date: '2027-02-30' })).datum).toBeTruthy();
		expect((await err({ endTime: '08:00' })).bis).toMatch(/vor dem Anfang/);
		expect((await err({ endDate: '2027-05-01', endTime: '08:00' })).bis).toMatch(
			/höchstens 31 Tage/
		);
		expect((await err({ projectId: 'abc' })).projekt).toBeTruthy();
		// Zeitraum gültig
		const z = await T.createTransport(
			who(P.req),
			A,
			input({ endDate: '2027-03-11', endTime: '12:00', target: 'store', placeId: '' })
		);
		expect(z.ok).toBe(true);
	});

	it('Rechte in der Datenbank: lesen, Transport und fremder Bereich können nicht anfragen', async () => {
		await expect(T.createTransport(who(P.les), A, input())).rejects.toThrow();
		await expect(T.createTransport(who(P.tr), A, input())).rejects.toThrow();
		const f = await T.createTransport(who(P.fremd), A, input());
		expect(f.ok).toBe(false);
		expect(await T.getTransport(P.fremd, A.id, id, true)).toBeNull();
		expect(await T.getTransport(P.req, B.id, id, true)).toBeNull();
	});

	it('Antworten nur durch Transport (Trigger), Hinweis an die anfragende Person', async () => {
		await expect(
			T.answerTransport(who(P.req), A, id, {
				answer: 'confirm',
				note: '',
				date: '',
				time: '',
				endDate: '',
				endTime: ''
			})
		).rejects.toThrow();
		await expect(
			T.answerTransport(who(P.verw), A, id, {
				answer: 'done',
				note: '',
				date: '',
				time: '',
				endDate: '',
				endTime: ''
			})
		).rejects.toThrow();
		const r = await T.answerTransport(who(P.tr), A, id, {
			answer: 'propose',
			note: 'Lieber am Nachmittag',
			date: '2027-03-10',
			time: '14:00',
			endDate: '',
			endTime: ''
		});
		expect(r).toEqual({ ok: true });
		const t = (await T.getTransport(P.req, A.id, id, true))!;
		expect(t.status).toBe('proposed');
		expect(t.proposedStartsAt?.toISOString()).toBe('2027-03-10T13:00:00.000Z');
		expect(t.answerNote).toBe('Lieber am Nachmittag');
		expect((await notes(P.req)).map((n) => n.label)).toEqual(['Neuigkeiten zu Transport 1']);
		// Auf einen Vorschlag wartet die anfragende Person; bestätigen geht nicht
		const c = await T.answerTransport(who(P.tr), A, id, {
			answer: 'confirm',
			note: '',
			date: '',
			time: '',
			endDate: '',
			endTime: ''
		});
		expect(c.ok).toBe(false);
	});

	it('Vorschlag annehmen nur durch die anfragende Person; Termin wird übernommen', async () => {
		expect((await T.acceptProposal(who(P.req2), A, id)).ok).toBe(false);
		expect(await T.acceptProposal(who(P.req), A, id)).toEqual({ ok: true });
		const t = (await T.getTransport(P.req, A.id, id, true))!;
		expect(t.status).toBe('confirmed');
		expect(t.startsAt.toISOString()).toBe('2027-03-10T13:00:00.000Z');
		expect((await notes(P.tr)).find((n) => n.link.endsWith(id))?.label).toBe(
			'Neuigkeiten zu Transport 1'
		);
		// Trigger: Termin direkt ändern geht nicht, auch nicht als Transport
		expect(
			await dbFehler(
				dbm.scoped(P.tr, (tx) =>
					tx.execute(sql`update transport set starts_at = now() where id = ${id}`)
				)
			)
		).toMatch(/Termin nicht änderbar/);
	});

	it('Zurückziehen nur durch die anfragende Person oder die Bereichsverwaltung; danach abgeschlossen', async () => {
		expect((await T.withdrawTransport(who(P.req2), A, id, false)).ok).toBe(false);
		const two = (await T.listTransports(P.req, A.id, { status: 'offen' }, true)).find(
			(x) => x.number === 2
		)!;
		expect((await T.withdrawTransport(who(P.verw), A, two.id, true)).ok).toBe(true);
		expect(
			(
				await T.answerTransport(who(P.tr), A, id, {
					answer: 'done',
					note: '',
					date: '',
					time: '',
					endDate: '',
					endTime: ''
				})
			).ok
		).toBe(true);
		expect((await T.withdrawTransport(who(P.req), A, id, false)).ok).toBe(false);
		expect(
			await dbFehler(
				dbm.scoped(P.tr, (tx) =>
					tx.execute(sql`update transport set status = 'confirmed' where id = ${id}`)
				)
			)
		).toMatch(/abgeschlossen/);
		const t = (await T.getTransport(P.req, A.id, id, true))!;
		expect(t.events.map((e) => e.kind)).toEqual(['requested', 'propose', 'accepted', 'done']);
		// abgeschlossene (1) und zurückgezogene (2) Transporte zählen nicht mehr
		const wg = (await L.listCarriers(P.les, A.id, { q: 'WG-0001' })).find(
			(c) => c.code === 'WG-0001'
		);
		expect([1, 2]).not.toContain(wg!.transport);
	});

	it('Liste: Status, nur meine, Woche, Namen nur mit Recht', async () => {
		const alle = await T.listTransports(P.les, A.id, { status: 'alle' }, false);
		expect(alle).toHaveLength(3);
		expect(alle.every((x) => x.person === '')).toBe(true);
		expect(JSON.stringify(alle)).not.toMatch(/Beispiel|personId/);
		expect(
			(await T.listTransports(P.tr, A.id, { status: 'erledigt' }, true)).map((x) => x.number).sort()
		).toEqual([1, 2]);
		expect(await T.listTransports(P.req2, A.id, { status: 'alle', mine: true }, true)).toEqual([]);
		const woche = await T.listTransports(
			P.tr,
			A.id,
			{
				status: 'alle',
				from: new Date('2027-03-08T00:00:00Z'),
				to: new Date('2027-03-15T00:00:00Z')
			},
			true
		);
		expect(woche).toHaveLength(3);
		expect(
			await T.listTransports(
				P.tr,
				A.id,
				{
					status: 'alle',
					from: new Date('2027-04-01T00:00:00Z'),
					to: new Date('2027-04-08T00:00:00Z')
				},
				true
			)
		).toEqual([]);
		expect(await T.listTransports(P.fremd, A.id, { status: 'alle' }, true)).toEqual([]);
	});

	it('Zeilen nachträglich anhängen geht nicht (Trigger), auch nicht durch die anfragende Person', async () => {
		await expect(
			dbm.scoped(P.req, (tx) =>
				tx.execute(
					sql`insert into transport_line (area_id, transport_id, item_id) values (${A.id}, ${id}, (select id from item where code = 'TL-0001'))`
				)
			)
		).rejects.toThrow();
	});

	it('Benachrichtigungen: nur eigene lesen und öffnen; gelesen; aufräumen', async () => {
		// drei Anfragen; Annehmen und Zurückziehen frischen den Hinweis zur selben Seite nur auf
		expect(await N.unreadCount(P.tr)).toBe(3);
		const mine = await N.listNotifications(P.tr);
		expect(await N.openNotification(P.req, mine[0].id)).toBeNull();
		expect(await N.openNotification(P.tr, mine[0].id)).toBe(mine[0].link);
		expect(await N.unreadCount(P.tr)).toBe(2);
		await N.markAllRead(P.tr);
		expect(await N.unreadCount(P.tr)).toBe(0);
		expect(await N.listNotifications(P.req)).not.toEqual([]);
		// App-Rolle darf nichts anlegen
		await expect(
			dbm.scoped(P.req, (tx) =>
				tx.execute(
					sql`insert into notification (person_id, kind, label, link) values (${P.tr}, 'x', 'x', '/')`
				)
			)
		).rejects.toThrow();
		await dbm.db.execute(
			sql`update notification set read_at = now() - interval '91 days' where person_id = ${P.tr}`
		);
		expect(await N.deleteOldNotifications()).toBe(3);
		expect(await N.listNotifications(P.tr)).toEqual([]);
		await expect(
			N.notify([P.tr], { areaId: A.id, kind: 'x', label: 'x', link: 'https://example.com' })
		).rejects.toThrow();
	});

	it('Angriffe in der Datenbank: Übergänge, Antwortfelder, Verlauf, Zeilen, Nummer (Nachprüfung 3a)', async () => {
		const neu = await T.createTransport(who(P.req), A, input({ codes: ['WG-0001'] }));
		if (!neu.ok) throw new Error('Anlegen');
		const t = neu.id;
		const als = (p: string, q: ReturnType<typeof sql>) =>
			dbFehler(dbm.scoped(p, (tx) => tx.execute(q)));
		// Vorschlag ohne Termin, Zurücksetzen, Annehmen umgehen
		expect(await als(P.tr, sql`update transport set status = 'proposed' where id = ${t}`)).toMatch(
			/ohne Termin/
		);
		expect(await als(P.tr, sql`update transport set status = 'requested' where id = ${t}`)).toMatch(
			/nicht erlaubt/
		);
		expect(
			await als(
				P.tr,
				sql`update transport set status = 'proposed', proposed_starts_at = '2030-01-01T10:00:00Z' where id = ${t}`
			)
		).toBe('');
		expect(await als(P.tr, sql`update transport set status = 'tentative' where id = ${t}`)).toMatch(
			/nicht erlaubt/
		);
		expect(await als(P.tr, sql`update transport set status = 'confirmed' where id = ${t}`)).toMatch(
			/nicht angenommen/
		);
		// Antwortfelder beim Zurückziehen bzw. Annehmen nicht fälschbar
		expect(
			await als(
				P.req,
				sql`update transport set status = 'withdrawn', answer_note = 'gefälscht' where id = ${t}`
			)
		).toMatch(/zieht zurück/);
		expect(
			await als(
				P.req,
				sql`update transport set status = 'confirmed', starts_at = proposed_starts_at, ends_at = proposed_ends_at, proposed_starts_at = null, answer_note = 'x' where id = ${t}`
			)
		).toMatch(/nicht angenommen/);
		// Verlauf nur per Trigger
		expect(
			await als(
				P.tr,
				sql`insert into transport_event (area_id, transport_id, kind, status, person_id) values (${A.id}, ${t}, 'done', 'done', ${P.tr})`
			)
		).not.toBe('');
		// Zeilen nur beim Anlegen; erledigt nur bei bestätigtem Transport
		expect(
			await als(
				P.req,
				sql`insert into transport_line (area_id, transport_id, item_id) values (${A.id}, ${t}, (select id from item where code = 'TL-0001'))`
			)
		).toMatch(/nur beim Anfragen/);
		expect(
			await als(P.tr, sql`update transport_line set done_at = now() where transport_id = ${t}`)
		).toMatch(/nicht änderbar/);
		// Nummer und Zeitstempel setzt die Datenbank
		await dbm.scoped(P.req, (tx) =>
			tx.execute(
				sql`insert into transport (area_id, number, target, starts_at, requested_by, created_at) values (${A.id}, 2147483647, 'store', '2030-01-01', ${P.req}, '2000-01-01')`
			)
		);
		const [n] = (await dbm.db.execute(
			sql`select number, created_at > now() - interval '1 minute' as frisch from transport where area_id = ${A.id} order by number desc limit 1`
		)) as unknown as { number: number; frisch: boolean }[];
		expect(n.number).toBeLessThan(100);
		expect(n.frisch).toBe(true);
		const ev = await T.getTransport(P.req, A.id, t, true);
		expect(ev!.events.map((e) => [e.kind, e.person])).toEqual([
			['requested', 'Ina Beispiel'],
			['propose', 'Max Muster']
		]);
	});

	it('Fluten: je Person und Seite ein ungelesener Hinweis', async () => {
		await N.markAllRead(P.tr);
		const link = '/bereich/bereich-a/transporte/00000000-0000-4000-8000-000000000999';
		for (let i = 0; i < 5; i++)
			await N.notify([P.tr], { areaId: A.id, kind: 'x', label: `Hinweis ${i}`, link });
		const l = (await N.listNotifications(P.tr)).filter((x) => !x.read);
		expect(l).toEqual([expect.objectContaining({ label: 'Hinweis 4', link })]);
	});

	it('Eingaben: beendetes Projekt, Vergangenheit, Lücke der Zeitumstellung', async () => {
		await dbm.db.execute(
			sql`insert into project (id, source, title, ended) values ('00000000-0000-4000-8000-000000000103', 'manual', 'Alt', true)`
		);
		const e = async (over: Partial<TransportInput>) => {
			const r = await T.createTransport(who(P.req), A, input(over));
			return r.ok ? {} : r.errors;
		};
		expect((await e({ projectId: '00000000-0000-4000-8000-000000000103' })).projekt).toBeTruthy();
		expect((await e({ date: '2001-01-01' })).datum).toMatch(/Vergangenheit/);
		expect((await e({ date: '2027-03-28', time: '02:30' })).datum).toMatch(/Zeitumstellung/);
		expect((await e({ date: '2027-03-28', time: '01:30', endTime: '02:15' })).bis).toMatch(
			/Zeitumstellung/
		);
		expect(
			(await T.createTransport(who(P.req), A, input({ date: '2027-03-28', time: '03:30' }))).ok
		).toBe(true);
	});

	it('0.48.0: Filter und Zahlen, „Wartet auf dich“, erste Kennungen, zuletzt gewählte Orte', async () => {
		const r = await T.createTransport(who(P.req), A, input({ date: '2027-05-03' }));
		expect(r.ok).toBe(true);
		const zahlen = await T.countTransports(P.tr, A.id, false);
		for (const k of ['offen', 'wartet', 'bestaetigt', 'erledigt'] as const) {
			const l = await T.listTransports(P.tr, A.id, { status: k }, true);
			expect(l).toHaveLength(zahlen[k]);
		}
		const wartet = await T.listTransports(P.tr, A.id, { status: 'wartet' }, true);
		expect(wartet.every((x) => x.status === 'requested' || x.status === 'proposed')).toBe(true);
		const best = await T.listTransports(P.tr, A.id, { status: 'bestaetigt' }, true);
		expect(best.every((x) => x.status === 'confirmed' || x.status === 'tentative')).toBe(true);
		// nur meine, anderer Bereich, Nur lesen ohne Namen
		expect(await T.countTransports(P.req2, A.id, true)).toEqual({
			offen: 0,
			wartet: 0,
			bestaetigt: 0,
			erledigt: 0
		});
		expect(await T.countTransports(P.fremd, A.id, false)).toEqual({
			offen: 0,
			wartet: 0,
			bestaetigt: 0,
			erledigt: 0
		});
		// erste Kennungen mit Ziel, Herkunft
		const neu = (await T.listTransports(P.tr, A.id, { status: 'alle' }, true)).find(
			(x) => r.ok && x.id === r.id
		)!;
		expect(neu.erste.map((x) => x.code)).toEqual(['TL-0001', 'WG-0001']);
		expect(neu.erste.find((x) => x.code === 'WG-0001')?.carrierId).toBeTruthy();
		expect(neu.von).toBeTruthy();
		// Wartet auf dich: Transport sieht neue Anfragen, die anfragende Person nur eigene Vorschläge
		const fuerTr = await T.waitingForMe(P.tr, A.id, true);
		expect(fuerTr.some((x) => r.ok && x.id === r.id)).toBe(true);
		expect(fuerTr.every((x) => x.status === 'requested' || x.status === 'proposed')).toBe(true);
		expect((await T.waitingForMe(P.req, A.id, false)).every((x) => x.status === 'proposed')).toBe(
			true
		);
		expect(await T.waitingForMe(P.req2, A.id, false)).toEqual([]);
		expect(await T.waitingForMe(P.fremd, A.id, true)).toEqual([]);
		expect(JSON.stringify(fuerTr)).not.toMatch(/Beispiel|personId|requested_by/);
		// zuletzt gewählte Orte: nur eigene Anfragen
		expect((await T.transportFormContext(P.req, A.id)).zuletzt).toEqual([ORT]);
		expect((await T.transportFormContext(P.req2, A.id)).zuletzt).toEqual([]);
	});

	it('0.48.0: Kennung prüfen – Art, Ort, Probleme, weitere Transporte, nur im eigenen Bereich', async () => {
		const wg = await T.lookupCode(P.req, A.id, ' wg-0001 ');
		expect(wg).toMatchObject({
			code: 'WG-0001',
			art: 'traeger',
			wo: 'Fach 01 A 01',
			problem: null
		});
		expect(wg!.titel).toMatch(/^Wagen · 1 Teil$/);
		expect(wg!.auch.length).toBeGreaterThan(0);
		expect(Object.keys(wg!.auch[0]).sort()).toEqual(['number', 'startsAt']);
		// ISO-Zeit, die jeder Browser liest
		expect(wg!.auch[0].startsAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
		expect(await T.lookupCode(P.req, A.id, 'TL-0001')).toMatchObject({
			art: 'teil',
			titel: 'Teil eins',
			wo: 'auf WG-0001'
		});
		expect(await T.lookupCode(P.req, A.id, 'WG-0009')).toMatchObject({ problem: 'ausgemustert' });
		expect(await T.lookupCode(P.req, A.id, 'TL-0002')).toMatchObject({ problem: 'ausgesondert' });
		expect(await T.lookupCode(P.req, A.id, 'XX-0001')).toBeNull();
		expect(await T.lookupCode(P.req, A.id, "x' or '1'='1")).toBeNull();
		expect(await T.lookupCode(P.req, A.id, '')).toBeNull();
		// fremder Bereich: RLS, auch über die Bereichs-ID von A
		expect(await T.lookupCode(P.fremd, A.id, 'WG-0001')).toBeNull();
		expect(await T.lookupCode(P.fremd, B.id, 'WG-0001')).toBeNull();
	});
});
