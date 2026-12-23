/** Abgleich mit dem Verzeichnis: Nur die eindeutige Antwort „gibt es nicht“ zählt als fehlend. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('openid-client', async (original) => ({
	...(await original<typeof import('openid-client')>()),
	discovery: vi.fn(async () => ({})),
	clientCredentialsGrant: vi.fn(async () => ({ access_token: 'test', expires_in: 3600 }))
}));

const ID = '11111111-2222-3333-4444-555555555555';
const DA = 'bbbbbbbb-0000-0000-0000-000000000001';
const WEG = 'bbbbbbbb-0000-0000-0000-000000000002';
const dir = mkdtempSync(join(tmpdir(), 'entra-abgleich-'));

describe('fehlende Konten in Entra', () => {
	let E: typeof import('./entra.ts');
	const antworten = (f: (oid: string) => Response) => {
		const m = vi.fn(async (u: string | URL) => f(String(u).split('/users/')[1].split('?')[0]));
		vi.stubGlobal('fetch', m);
		return m;
	};
	const nichtGefunden = () =>
		Response.json({ error: { code: 'Request_ResourceNotFound' } }, { status: 404 });

	beforeAll(async () => {
		const key = join(dir, 'key.pem');
		const cert = join(dir, 'cert.pem');
		execFileSync(
			'openssl',
			`req -x509 -newkey rsa:2048 -nodes -subj /CN=test -keyout ${key} -out ${cert} -days 2`.split(
				' '
			),
			{ stdio: 'ignore' }
		);
		const pem = join(dir, 'beide.pem');
		writeFileSync(pem, readFileSync(key, 'utf8') + readFileSync(cert, 'utf8'));
		vi.stubEnv('ENTRA_TENANT_ID', ID);
		vi.stubEnv('ENTRA_CLIENT_ID', ID);
		vi.stubEnv('ENTRA_CLIENT_CERT_PATH', pem);
		E = await import('./entra.ts');
	});
	afterEach(() => vi.unstubAllGlobals());
	afterAll(() => {
		vi.unstubAllEnvs();
		rmSync(dir, { recursive: true, force: true });
	});

	it('meldet nur nicht vorhandene Konten, fragt nur die Kennung ab', async () => {
		const m = antworten((oid) => (oid === DA ? Response.json({ id: DA }) : nichtGefunden()));
		expect(await E.fehlendeKonten([DA, WEG])).toEqual(new Set([WEG]));
		expect(String(m.mock.calls[0][0])).toBe(
			`https://graph.microsoft.com/v1.0/users/${DA}?$select=id`
		);
	});

	it('jede andere Antwort bricht ab', async () => {
		for (const antwort of [
			() => new Response('', { status: 404 }),
			() => Response.json({ error: { code: 'ResourceNotFound' } }, { status: 404 }),
			() => Response.json({ error: { code: 'Request_ResourceNotFound' } }, { status: 403 }),
			() => new Response('', { status: 429, headers: { 'retry-after': '0' } }),
			() => new Response('', { status: 503 }),
			() => Response.json({ id: WEG })
		]) {
			antworten(antwort);
			await expect(E.fehlendeKonten([DA])).rejects.toThrow();
		}
	});

	it('gedrosselt: wartet und fragt noch einmal', async () => {
		let n = 0;
		antworten(() =>
			n++ === 0
				? new Response('', { status: 429, headers: { 'retry-after': '0' } })
				: Response.json({ id: DA })
		);
		expect(await E.fehlendeKonten([DA])).toEqual(new Set());
		expect(n).toBe(2);
	});

	it('ungültige Kennungen gelangen nicht in die Adresse', async () => {
		const m = antworten(nichtGefunden);
		await expect(E.fehlendeKonten(['../me'])).rejects.toThrow();
		expect(m).not.toHaveBeenCalled();
	});

	it('nicht eingerichtet: null', async () => {
		vi.stubEnv('ENTRA_TENANT_ID', '');
		expect(await E.fehlendeKonten([DA])).toBeNull();
		vi.stubEnv('ENTRA_TENANT_ID', ID);
	});
});
