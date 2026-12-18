/**
 * Eigenes Logo mit echter Datenbank: Prüfung am Inhalt, Neukodieren im Worker (Metadaten
 * weg, Transparenz bleibt, Größe begrenzt), Wettlauf mit neuem Upload, Entfernen, Aufräumen.
 */
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('TEST_DATABASE_URL fehlt');

const ADMIN = '00000000-0000-4000-8000-0000000000d1';
const who = { personId: ADMIN, ip: '192.0.2.1' };

describe.skipIf(!url)('Logo', () => {
	let M: typeof import('./marke.ts');
	let W: typeof import('../../../worker/marke.ts');
	let dbm: typeof import('./db/index.ts');

	beforeAll(async () => {
		process.env.FILES_DIR = await mkdtemp(join(tmpdir(), 'bestand-logo-'));
		const { setupTestDatabase } = await import('./db/test-db.ts');
		await setupTestDatabase('logo');
		M = await import('./marke.ts');
		W = await import('../../../worker/marke.ts');
		dbm = await import('./db/index.ts');
		await dbm.db.execute(
			sql`insert into person (id, email, display_name, auth_source) values (${ADMIN}, 'a@example.com', 'Ina Beispiel', 'entra')`
		);
	});

	afterAll(async () => {
		await dbm?.closeDb();
	});

	const png = (w: number, h: number) =>
		sharp({
			create: { width: w, height: h, channels: 4, background: { r: 200, g: 30, b: 60, alpha: 0.5 } }
		})
			.withMetadata({ exif: { IFD0: { Copyright: 'Beispiel' } } })
			.png()
			.toBuffer();

	it('lehnt leere, zu große und fremde Dateien ab (auch SVG)', async () => {
		expect(await M.saveLogo(who, new Uint8Array())).toMatchObject({ ok: false });
		expect(await M.saveLogo(who, new Uint8Array(M.LOGO_MAX_BYTES + 1))).toMatchObject({
			ok: false,
			message: expect.stringContaining('2 MB')
		});
		const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
		expect(await M.saveLogo(who, svg)).toMatchObject({
			ok: false,
			message: expect.stringContaining('kein SVG')
		});
		expect(await M.loadLogoStand()).toBeNull();
	});

	it('Worker kodiert neu: WebP, ohne Metadaten, Transparenz bleibt, höchstens 640 × 160', async () => {
		const bild = await png(2000, 400);
		expect((await sharp(bild).metadata()).exif).toBeTruthy();
		expect(await M.saveLogo(who, new Uint8Array(bild))).toEqual({ ok: true });
		expect(await M.loadLogoStand()).toMatchObject({ status: 'pending' });
		expect(await M.aktuellesLogo()).toBeNull();

		expect(await W.processLogo()).toBe(true);
		const stand = await M.loadLogoStand();
		expect(stand).toMatchObject({ status: 'ready', breite: 640, hoehe: 128 });
		if (stand?.status !== 'ready') throw new Error('nicht fertig');
		const datei = await readFile(M.logoPfad(stand.sha));
		const meta = await sharp(datei).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.hasAlpha).toBe(true);
		expect(meta.exif).toBeUndefined();
		expect(await readdir(M.logoEingang())).toEqual([]);
		// Protokoll ohne Inhalt der Datei
		const [log] = (await dbm.db.execute(
			sql`select action, details from audit_log where action = 'settings.logo' order by at desc limit 1`
		)) as unknown as { action: string; details: Record<string, unknown> }[];
		expect(Object.keys(log.details).sort()).toEqual(['bytes', 'id', 'typ']);
		// nichts mehr zu tun
		expect(await W.processLogo()).toBe(false);
	});

	it('Auslieferung: nur angemeldet, nur das geltende Logo, sichere Header', async () => {
		const { GET } = await import('../../routes/(app)/marke/[sha]/+server.ts');
		const stand = await M.loadLogoStand();
		if (stand?.status !== 'ready') throw new Error('nicht fertig');
		const aufruf = (sha: string, angemeldet = true) =>
			GET({
				locals: angemeldet ? { principal: { personId: ADMIN, systemAdmin: true } } : {},
				params: { sha }
			} as never) as Promise<Response>;
		const r = await aufruf(stand.sha);
		expect(r.status).toBe(200);
		expect(r.headers.get('content-type')).toBe('image/webp');
		expect(r.headers.get('x-content-type-options')).toBe('nosniff');
		expect(r.headers.get('content-security-policy')).toContain('sandbox');
		expect(r.headers.get('cross-origin-resource-policy')).toBe('same-origin');
		expect(r.headers.get('cache-control')).toContain('no-store');
		await expect(aufruf('b'.repeat(64))).rejects.toMatchObject({ status: 404 });
		await expect(aufruf('../x')).rejects.toMatchObject({ status: 404 });
		await expect(aufruf(stand.sha, false)).rejects.toMatchObject({ status: 401 });
	});

	it('unlesbares und zu kleines Bild: failed, das bisherige Logo bleibt', async () => {
		const vorher = await M.loadLogoStand();
		if (vorher?.status !== 'ready') throw new Error('nicht fertig');
		const kaputt = new Uint8Array([
			0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8
		]);
		expect(await M.saveLogo(who, kaputt)).toEqual({ ok: true });
		// während der Aufbereitung gilt das alte
		expect(M.geltendesLogo(await M.loadLogoStand())?.sha).toBe(vorher.sha);
		expect(await W.processLogo()).toBe(true);
		const nachher = await M.loadLogoStand();
		expect(nachher).toMatchObject({ status: 'failed' });
		expect(M.geltendesLogo(nachher)?.sha).toBe(vorher.sha);
		expect(await readdir(join(process.env.FILES_DIR!, 'marke'))).toEqual(
			expect.arrayContaining([`${vorher.sha}.webp`])
		);

		expect(await M.saveLogo(who, new Uint8Array(await png(40, 8)))).toEqual({ ok: true });
		expect(await W.processLogo()).toBe(true);
		expect(M.geltendesLogo(await M.loadLogoStand())?.sha).toBe(vorher.sha);
	});

	it('Dekompressionsbombe und GIF abgelehnt, animiertes Bild nur erstes Bild', async () => {
		const bombe = await sharp({
			create: { width: 5001, height: 5001, channels: 3, background: '#fff' }
		})
			.png({ compressionLevel: 9 })
			.toBuffer();
		await expect(W.encodeLogo(bombe)).rejects.toThrow();
		const gif = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#000' } })
			.gif()
			.toBuffer();
		expect(await M.saveLogo(who, new Uint8Array(gif))).toMatchObject({ ok: false });
		// drei Bilder à 64 × 32 übereinander = Animation
		const animiert = await sharp(Buffer.alloc(64 * 96 * 4, 200), {
			raw: { width: 64, height: 96, channels: 4, pageHeight: 32 }
		})
			.webp({ loop: 0 })
			.toBuffer();
		const { info } = await W.encodeLogo(animiert);
		// nur das erste der drei Bilder, nicht alle untereinander
		expect(info.height).toBe(32);
	});

	it('zu viele Versuche: der elfte in zehn Minuten wird abgelehnt (auch abgelehnte zählen)', async () => {
		const andere = { personId: '00000000-0000-4000-8000-0000000000d2', ip: '192.0.2.2' };
		for (let i = 0; i < 10; i++) {
			expect(await M.saveLogo(andere, new Uint8Array())).toMatchObject({ ok: false });
		}
		expect(await M.saveLogo(andere, new Uint8Array())).toMatchObject({
			ok: false,
			message: expect.stringContaining('Zu viele')
		});
	});

	it('neuer Upload während der Verarbeitung: der neue bleibt wartend', async () => {
		expect(await M.saveLogo(who, new Uint8Array(await png(300, 100)))).toEqual({ ok: true });
		const erster = await M.loadLogoStand();
		// Worker liest den ersten Stand, dann kommt ein zweiter Upload
		const { db } = dbm;
		const zweiterId = '00000000-0000-4000-8000-00000000beef';
		await writeFile(M.logoEingang(zweiterId), await png(200, 50));
		const verarbeitet = W.processLogo();
		await db.execute(
			sql`update app_setting set value = ${JSON.stringify({ status: 'pending', id: zweiterId })}::jsonb where key = 'branding.logo'`
		);
		await verarbeitet;
		const jetzt = await M.loadLogoStand();
		expect(jetzt?.id).not.toBe(erster?.id);
		expect(jetzt).toMatchObject({ status: expect.stringMatching(/pending|ready/), id: zweiterId });
		await W.processLogo();
		expect(await M.loadLogoStand()).toMatchObject({ status: 'ready', id: zweiterId });
	});

	it('entfernen: kein Logo mehr, Aufräumen löscht die Datei, Protokoll', async () => {
		await M.removeLogo(who);
		expect(await M.loadLogoStand()).toBeNull();
		expect(await W.aufraeumenLogo()).toBeGreaterThan(0);
		expect(await readdir(join(process.env.FILES_DIR!, 'marke'))).toEqual(['incoming']);
		const [{ n }] = (await dbm.db.execute(
			sql`select count(*)::int as n from audit_log where action = 'settings.logo_removed'`
		)) as unknown as { n: number }[];
		expect(n).toBe(1);
	});

	it('gespeicherter Stand wird streng gelesen', () => {
		const id = '00000000-0000-4000-8000-000000000001';
		const sha = 'a'.repeat(64);
		expect(M.logoStandAus({ status: 'ready', id, sha, breite: 10, hoehe: 10 })).toMatchObject({
			sha
		});
		expect(M.logoStandAus({ status: 'ready', id, sha: '../x', breite: 10, hoehe: 10 })).toBeNull();
		expect(M.logoStandAus({ status: 'ready', id, sha, breite: 0, hoehe: 10 })).toBeNull();
		expect(M.logoStandAus({ status: 'pending', id: '../../etc' })).toBeNull();
		expect(
			M.logoStandAus({ status: 'failed', id, vorher: { sha: 'x', breite: 1, hoehe: 1 } })
		).toEqual({
			status: 'failed',
			id,
			vorher: null
		});
		expect(M.logoStandAus('x')).toBeNull();
		expect(() => M.logoPfad('../x')).toThrow();
	});
});
