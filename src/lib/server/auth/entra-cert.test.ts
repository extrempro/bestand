import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { getEntraConfig, loadClientCertificate } from './entra.ts';

const dir = mkdtempSync(join(tmpdir(), 'entra-cert-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function makePem(days: number): string {
	const key = join(dir, `key${days}.pem`);
	const cert = join(dir, `cert${days}.pem`);
	execFileSync(
		'openssl',
		[
			'req',
			'-x509',
			'-newkey',
			'rsa:2048',
			'-nodes',
			'-subj',
			'/CN=test',
			'-keyout',
			key,
			'-out',
			cert,
			'-days',
			String(days)
		],
		{ stdio: 'ignore' }
	);
	return readFileSync(key, 'utf8') + readFileSync(cert, 'utf8');
}

describe('Zertifikat für die Anmeldung bei Entra', () => {
	it('liest Schlüssel und Zertifikat, Fingerabdruck als base64url', async () => {
		const r = await loadClientCertificate(makePem(30));
		expect(r.key.type).toBe('private');
		expect(r.key.extractable).toBe(false);
		expect(r.x5tS256).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(r.key.algorithm.name).toBe('RSA-PSS');
	});
	it('lehnt eine Datei ohne Zertifikat ab', async () => {
		const pem = makePem(30).split('-----BEGIN CERTIFICATE-----')[0];
		await expect(loadClientCertificate(pem)).rejects.toThrow(/unvollständig/);
	});
	it('Konfiguration nur mit gültigen IDs und Pfad', () => {
		const id = '11111111-2222-3333-4444-555555555555';
		expect(getEntraConfig({ ENTRA_TENANT_ID: id, ENTRA_CLIENT_ID: id })).toBeNull();
		expect(
			getEntraConfig({ ENTRA_TENANT_ID: 'x', ENTRA_CLIENT_ID: id, ENTRA_CLIENT_CERT_PATH: '/a' })
		).toBeNull();
		expect(
			getEntraConfig({ ENTRA_TENANT_ID: id, ENTRA_CLIENT_ID: id, ENTRA_CLIENT_CERT_PATH: '/a' })
		).toMatchObject({ tenantId: id, adminGroupId: null });
	});
});
