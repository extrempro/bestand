/** Mail und Mindestbestand mit echter Datenbank: Ablage, Versand, Wiederholung, Meldung einmal je Unterschreiten. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MailConfig, Transport } from './mail.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const P = {
	verw: '00000000-0000-4000-8000-0000000000c1',
	fremd: '00000000-0000-4000-8000-0000000000c2',
	extern: '00000000-0000-4000-8000-0000000000c3',
	bearb: '00000000-0000-4000-8000-0000000000c4'
};
const TYP = '00000000-0000-4000-8000-0000000000d1';
const SI = '00000000-0000-4000-8000-0000000000d2';
const BLOCK = '00000000-0000-4000-8000-0000000000b1';
const SLOT = '00000000-0000-4000-8000-0000000000b2';
const cfg: MailConfig = {
	sender: 'bestand@example.com',
	domains: ['example.com'],
	entra: { tenantId: 't', clientId: 'c', certPath: '/x', adminGroupId: null }
};

describe.skipIf(!url)('Mail und Mindestbestand', () => {
	let M: typeof import('./mail.ts');
	let S: typeof import('./mindestbestand.ts');
	let dbm: typeof import('./db/index.ts');
	const rows = async <T>(q: ReturnType<typeof sql>) => (await dbm.db.execute(q)) as unknown as T[];
	const outbox = () =>
		rows<{
			to_address: string;
			subject: string;
			body: string;
			attempts: number;
			sent_at: Date | null;
			failed_at: Date | null;
			last_error: string | null;
		}>(sql`select * from mail_outbox order by created_at, to_address`);
	const setQty = (q: number) =>
		dbm.db.execute(sql`update stock_level set qty = ${q} where stock_item_id = ${SI}`);

	beforeAll(async () => {
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('mail');
		M = await import('./mail.ts');
		S = await import('./mindestbestand.ts');
		dbm = await import('./db/index.ts');
		const { db } = dbm;
		await db.execute(
			sql`insert into area (id, slug, name) values (${A}, 'bereich-a', 'Bereich A'), (${B}, 'bereich-b', 'Bereich B')`
		);
		await db.execute(sql`insert into person (id, email, display_name, auth_source) values
			(${P.verw}, 'ina@example.com', 'Ina Beispiel', 'entra'), (${P.fremd}, 'max@example.com', 'Max Muster', 'entra'),
			(${P.extern}, 'eva@other.test', 'Eva Beispiel', 'entra'), (${P.bearb}, 'tom@example.com', 'Tom Muster', 'entra')`);
		await db.execute(sql`insert into person_area_role (person_id, area_id, role, group_id) values
			(${P.verw}, ${A}, 'verwaltung', 'g1'), (${P.fremd}, ${B}, 'verwaltung', 'g2'),
			(${P.extern}, ${A}, 'verwaltung', 'g3'), (${P.bearb}, ${A}, 'bearbeiten', 'g4')`);
		await db.execute(
			sql`insert into item_type (id, area_id, name, size_kind, code_prefix) values (${TYP}, ${A}, 'Ware', 'none', 'MA')`
		);
		await db.execute(
			sql`insert into location (id, area_id, kind, label, search_key) values (${BLOCK}, ${A}, 'block', 'Block 1', 'BLOCK1')`
		);
		await db.execute(sql`insert into location (id, area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind) values
			(${SLOT}, ${A}, 'slot', ${BLOCK}, '01 A 01', '1A1', 1, 1, 1, 2, 'stock')`);
		await db.execute(
			sql`insert into stock_item (id, area_id, item_type_id, code, search_key, title, min_qty) values (${SI}, ${A}, ${TYP}, 'MA-0001', 'MA1', 'Ware eins', 10)`
		);
		await db.execute(
			sql`insert into stock_level (area_id, stock_item_id, slot_id, qty) values (${A}, ${SI}, ${SLOT}, 20)`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	it('Ablage: nur erlaubte Domains, doppelte Adressen einmal, ohne Einrichtung nichts', async () => {
		expect(
			await M.queueMail(
				['ina@example.com', 'INA@example.com', 'eva@other.test', null],
				{ kind: 'test', subject: 'Betreff\nX', body: 'Text' },
				cfg
			)
		).toBe(1);
		expect(
			await M.queueMail(['ina@example.com'], { kind: 'test', subject: 's', body: 'b' }, null)
		).toBe(0);
		const [m] = await outbox();
		expect([m.to_address, m.subject]).toEqual(['ina@example.com', 'Betreff X']);
		await dbm.db.execute(sql`delete from mail_outbox`);
	});

	it('Versand: Erfolg, Wiederholung mit Wartezeit, endgültige Fehler, Domain beim Senden erneut geprüft', async () => {
		await M.queueMail(
			['a@example.com', 'b@example.com', 'c@example.com'],
			{ kind: 'test', subject: 's', body: 'b' },
			cfg
		);
		const calls: string[] = [];
		const send: Transport = async (_c, m) => {
			calls.push(m.to);
			if (m.to === 'a@example.com') return { ok: true };
			if (m.to === 'b@example.com') return { ok: false, code: 'graph-503', retry: true };
			return { ok: false, code: 'graph-403', retry: false };
		};
		expect(await M.sendDue(cfg, send)).toEqual({ sent: 1, failed: 1 });
		let o = await outbox();
		expect(
			o.map((m) => [m.to_address, m.attempts, !!m.sent_at, !!m.failed_at, m.last_error])
		).toEqual([
			['a@example.com', 1, true, false, null],
			['b@example.com', 1, false, false, 'graph-503'],
			['c@example.com', 1, false, true, 'graph-403']
		]);
		// erneuter Lauf sofort: b wartet noch
		expect(await M.sendDue(cfg, send)).toEqual({ sent: 0, failed: 0 });
		expect(calls).toHaveLength(3);
		// Domain inzwischen nicht mehr erlaubt: nicht senden, endgültig
		await dbm.db.execute(
			sql`update mail_outbox set next_attempt_at = now() where to_address = 'b@example.com'`
		);
		expect(await M.sendDue({ ...cfg, domains: ['example.org'] }, send)).toEqual({
			sent: 0,
			failed: 1
		});
		expect(calls).toHaveLength(3);
		o = await outbox();
		expect(o.find((m) => m.to_address === 'b@example.com')?.last_error).toBe('domain');
		const log = await rows<{ action: string; details: Record<string, unknown> }>(
			sql`select action, details from audit_log where action like 'mail.%' order by at, action`
		);
		expect(log.map((l) => l.action).sort()).toEqual(['mail.failed', 'mail.failed', 'mail.sent']);
		expect(JSON.stringify(log)).not.toContain('a@example.com');
		// nach 30 Tagen gelöscht, auch nie versandte
		await dbm.db.execute(
			sql`update mail_outbox set sent_at = now() - interval '31 days' where sent_at is not null`
		);
		expect(await M.deleteOldMails()).toBe(1);
		await M.queueMail(['e@example.com'], { kind: 'test', subject: 's', body: 'b' }, cfg);
		await dbm.db.execute(
			sql`update mail_outbox set created_at = now() - interval '31 days' where to_address = 'e@example.com'`
		);
		expect(await M.deleteOldMails()).toBe(1);
		await dbm.db.execute(sql`delete from mail_outbox`);
	});

	it('ein Fehler beim Verbuchen bricht den Stapel nicht ab', async () => {
		await M.queueMail(
			['f@example.com', 'g@example.com'],
			{ kind: 'test', subject: 's', body: 'b' },
			cfg
		);
		const send: Transport = async (_c, m) => {
			if (m.to === 'f@example.com') throw new Error('kaputt');
			return { ok: true };
		};
		expect(await M.sendDue(cfg, send)).toEqual({ sent: 1, failed: 0 });
		const o = await outbox();
		expect(o.map((m) => [m.to_address, !!m.sent_at, m.attempts])).toEqual([
			['f@example.com', false, 1],
			['g@example.com', true, 1]
		]);
		await dbm.db.execute(sql`delete from mail_outbox`);
	});

	it('nach höchstens 8 Versuchen endgültig gescheitert', async () => {
		await M.queueMail(['d@example.com'], { kind: 'test', subject: 's', body: 'b' }, cfg);
		const send: Transport = async () => ({ ok: false, code: 'netz', retry: true });
		for (let i = 0; i < M.MAX_ATTEMPTS; i++) {
			await dbm.db.execute(sql`update mail_outbox set next_attempt_at = now()`);
			await M.sendDue(cfg, send);
		}
		const [m] = await outbox();
		expect([m.attempts, !!m.failed_at]).toEqual([8, true]);
		await dbm.db.execute(sql`delete from mail_outbox`);
	});

	it('Mindestbestand: einmal je Unterschreiten an die Bereichsverwaltung, erneut nach Auffüllen frühestens nach 24 Stunden', async () => {
		const t0 = new Date('2030-01-01T08:00:00Z');
		const origin = 'https://bestand.example.com';
		expect(await S.checkMinimum(origin, t0)).toEqual({ below: 0, notified: 0 });
		await setQty(3);
		const mail = M.getMailConfig;
		// Versand nur, wenn Mail eingerichtet ist: hier über eine Testeinrichtung
		process.env.ENTRA_TENANT_ID = '00000000-0000-4000-8000-000000000001';
		process.env.ENTRA_CLIENT_ID = '00000000-0000-4000-8000-000000000002';
		process.env.ENTRA_CLIENT_CERT_PATH = '/x.pem';
		process.env.MAIL_SENDER = 'bestand@example.com';
		process.env.MAIL_ALLOWED_DOMAINS = 'example.com';
		expect(mail()).not.toBeNull();
		expect(await S.checkMinimum(origin, t0)).toEqual({ below: 1, notified: 1 });
		const n = await rows<{ person_id: string; label: string; link: string }>(
			sql`select person_id, label, link from notification order by person_id`
		);
		// nur Verwaltung des Bereichs (auch mit fremder Domain in der App), nicht Bearbeiten, nicht Bereich B
		expect(n.map((x) => x.person_id).sort()).toEqual([P.verw, P.extern].sort());
		expect(n[0]).toMatchObject({
			label: 'Neuigkeiten zu MA-0001',
			link: `/bereich/bereich-a/mengen/${SI}`
		});
		const o = await outbox();
		expect(o.map((m) => m.to_address)).toEqual(['ina@example.com']);
		expect(o[0].subject).toBe('Bestand: Neuigkeiten zu MA-0001');
		expect(o[0].body).toContain(`${origin}/bereich/bereich-a/mengen/${SI}`);
		expect(o[0].body).not.toMatch(/Ware eins|3|10/);
		// weiter unter: keine neue Meldung
		expect(await S.checkMinimum(origin, new Date('2030-01-03T08:00:00Z'))).toEqual({
			below: 1,
			notified: 0
		});
		// aufgefüllt und kurz danach wieder unter: innerhalb von 24 Stunden keine neue Meldung
		await setQty(15);
		expect(await S.checkMinimum(origin, t0)).toEqual({ below: 0, notified: 0 });
		await setQty(2);
		expect(await S.checkMinimum(origin, new Date('2030-01-01T20:00:00Z'))).toEqual({
			below: 1,
			notified: 0
		});
		// noch immer darunter: nach Ablauf der 24 Stunden wird nachgeholt
		expect(await S.checkMinimum(origin, new Date('2030-01-02T09:00:00Z'))).toEqual({
			below: 1,
			notified: 1
		});
		expect(await outbox()).toHaveLength(2);
		// mehrere Artikel in einem Lauf: eine Sammelmail je Person
		await dbm.db.execute(sql`delete from mail_outbox`);
		await setQty(15);
		await S.checkMinimum(origin, new Date('2030-01-04T09:00:00Z'));
		await dbm.db.execute(
			sql`insert into stock_item (area_id, item_type_id, code, search_key, title, min_qty) values (${A}, ${TYP}, 'MA-0002', 'MA2', 'Ware zwei', 1)`
		);
		await setQty(2);
		expect(await S.checkMinimum(origin, new Date('2030-01-04T09:01:00Z'))).toEqual({
			below: 2,
			notified: 2
		});
		const sammel = await outbox();
		expect(sammel.map((m) => [m.to_address, m.subject])).toEqual([
			['ina@example.com', 'Bestand: Neuigkeiten zu 2 Mengenartikeln']
		]);
		expect(sammel[0].body).toContain(`${origin}/bereich/bereich-a/mengen?unter=1`);
		await dbm.db.execute(sql`delete from stock_item where code = 'MA-0002'`);
		// inaktiver Bereich oder Artikel: nicht gemeldet
		await setQty(15);
		await S.checkMinimum(origin, t0);
		await dbm.db.execute(sql`update area set active = false where id = ${A}`);
		await setQty(1);
		expect(await S.checkMinimum(origin, new Date('2030-02-01T09:00:00Z'))).toEqual({
			below: 0,
			notified: 0
		});
		await dbm.db.execute(sql`update area set active = true where id = ${A}`);
		for (const k of [
			'ENTRA_TENANT_ID',
			'ENTRA_CLIENT_ID',
			'ENTRA_CLIENT_CERT_PATH',
			'MAIL_SENDER',
			'MAIL_ALLOWED_DOMAINS'
		])
			delete process.env[k];
	});
});
