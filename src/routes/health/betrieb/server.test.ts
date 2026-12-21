/** /health/betrieb (0.65.0): Zugang, Statuscodes, nur Zustände in der Antwort. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const stand = vi.hoisted(() => ({ ok: true, fehler: false }));
vi.mock('#lib/server/betrieb.ts', () => ({
	betriebZugang: () => {
		const t = process.env.BETRIEB_TOKEN?.trim();
		return t && t.length >= 32 ? t : null;
	},
	betriebStand: async () => {
		if (stand.fehler) throw new Error('db');
		return {
			ok: stand.ok,
			worker: { zustand: 'ok', stand: { version: '0.65.0', gestartet: 'x', herzschlag: 'y' } },
			aufgaben: [
				{
					aufgabe: 'mail',
					titel: 'Mails',
					takt: '',
					zustand: stand.ok ? 'ok' : 'fehler',
					lauf: { hinweis: 'geheim' }
				}
			]
		};
	}
}));

const { GET } = await import('./+server.ts');
const TOKEN = 'z'.repeat(40);
const rufe = (auth?: string) =>
	GET({
		request: new Request('http://localhost/health/betrieb', {
			headers: auth ? { authorization: auth } : {}
		})
	} as never) as Promise<Response>;

afterEach(() => {
	delete process.env.BETRIEB_TOKEN;
	stand.ok = true;
	stand.fehler = false;
});

describe('/health/betrieb', () => {
	it('ohne eingerichteten Zugang 404, auch mit Header', async () => {
		expect((await rufe(`Bearer ${TOKEN}`)).status).toBe(404);
		process.env.BETRIEB_TOKEN = 'zu-kurz';
		expect((await rufe('Bearer zu-kurz')).status).toBe(404);
	});

	it('falscher oder fehlender Zugang 401 ohne Inhalt', async () => {
		process.env.BETRIEB_TOKEN = TOKEN;
		for (const a of [
			undefined,
			TOKEN,
			`Bearer ${TOKEN}x`,
			`Basic ${TOKEN}`,
			'Bearer ',
			`Bearer ${TOKEN} x`
		]) {
			const r = await rufe(a);
			expect(r.status, String(a)).toBe(401);
			expect(r.headers.get('www-authenticate')).toBe('Bearer');
			expect(await r.text()).toBe('');
		}
		// Schema ohne Rücksicht auf Groß- und Kleinschreibung (RFC 9110)
		expect((await rufe(`bearer ${TOKEN}`)).status).toBe(200);
	});

	it('200 bzw. 503 mit Zuständen, ohne Hinweise, Zeiten oder Version', async () => {
		process.env.BETRIEB_TOKEN = TOKEN;
		let r = await rufe(`Bearer ${TOKEN}`);
		expect(r.status).toBe(200);
		expect(r.headers.get('cache-control')).toBe('no-store');
		expect(await r.json()).toEqual({ status: 'ok', worker: 'ok', aufgaben: { mail: 'ok' } });
		stand.ok = false;
		r = await rufe(`Bearer ${TOKEN}`);
		expect(r.status).toBe(503);
		expect(await r.text()).not.toMatch(/geheim|0\.65/);
		stand.fehler = true;
		r = await rufe(`Bearer ${TOKEN}`);
		expect(r.status).toBe(503);
		expect(await r.json()).toEqual({ status: 'fehler' });
	});
});
