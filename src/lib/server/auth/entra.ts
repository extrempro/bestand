/**
 * Anmeldung über Microsoft Entra ID per OpenID Connect (Spec Kap. 4).
 *
 * - Authorization Code Flow mit PKCE, state und nonce.
 * - Die App weist sich mit einem Zertifikat aus (private_key_jwt), nicht mit
 *   einem Client-Secret. ENTRA_CLIENT_CERT_PATH zeigt auf eine PEM-Datei mit
 *   privatem Schlüssel und Zertifikat (Docker-Secret).
 * - Gruppen kommen per Microsoft Graph (transitiveMemberOf, delegiert), damit
 *   verschachtelte Gruppen zählen und keine Obergrenze im Token greift.
 */
import { createHash, createPrivateKey, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as oidc from 'openid-client';
import { safeTarget } from '../../ziel.ts';

/** Kurzlebiges Cookie mit state, nonce und PKCE-Verifier während der Anmeldung. */
export const OIDC_COOKIE = '__Host-bestand-oidc';

/** Einziges externes Ziel für Weiterleitungen (redirect(..., { external })). */
export const ENTRA_LOGIN_ORIGINS = ['https://login.microsoftonline.com'];

export const ENTRA_SCOPES = 'openid profile email User.Read GroupMember.Read.All';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function guidOrNull(value: string | undefined | null): string | null {
	const v = value?.trim();
	return v && GUID.test(v) ? v.toLowerCase() : null;
}

export interface EntraConfig {
	tenantId: string;
	clientId: string;
	certPath: string;
	adminGroupId: string | null;
}

/** null, wenn die Anmeldung mit Microsoft nicht vollständig eingerichtet ist. */
export function getEntraConfig(env = process.env): EntraConfig | null {
	const tenantId = guidOrNull(env.ENTRA_TENANT_ID);
	const clientId = guidOrNull(env.ENTRA_CLIENT_ID);
	const certPath = env.ENTRA_CLIENT_CERT_PATH?.trim();
	if (!tenantId || !clientId || !certPath) return null;
	return { tenantId, clientId, certPath, adminGroupId: guidOrNull(env.ENTRA_ADMIN_GROUP_ID) };
}

function pemBlock(pem: string, label: RegExp): string {
	const re = new RegExp(`-----BEGIN (${label.source})-----[\\s\\S]+?-----END \\1-----`);
	const m = re.exec(pem);
	if (!m) throw new Error('PEM-Datei unvollständig (Schlüssel oder Zertifikat fehlt)');
	return m[0];
}

/**
 * Schlüssel und Kopfzeile für die Client Assertion. Entra erkennt das
 * Zertifikat am SHA-256-Fingerabdruck (x5t#S256, base64url); signiert wird
 * mit RSA-PSS (PS256), wie Microsoft es für x5t#S256 vorsieht.
 */
export async function loadClientCertificate(pem: string) {
	const keyPem = pemBlock(pem, /(?:RSA )?PRIVATE KEY/);
	const cert = new X509Certificate(pemBlock(pem, /CERTIFICATE/));
	if (new Date(cert.validTo).getTime() < Date.now()) {
		throw new Error('Zertifikat für Entra ist abgelaufen');
	}
	const der = createPrivateKey(keyPem).export({ type: 'pkcs8', format: 'der' });
	const key = await globalThis.crypto.subtle.importKey(
		'pkcs8',
		der,
		{ name: 'RSA-PSS', hash: 'SHA-256' },
		false,
		['sign']
	);
	const x5tS256 = createHash('sha256').update(cert.raw).digest('base64url');
	return { key, x5tS256, validTo: new Date(cert.validTo) };
}

let cached: { key: string; config: oidc.Configuration } | null = null;

/** OIDC-Konfiguration per Discovery, je Tenant/Client zwischengespeichert. */
export async function getOidcConfiguration(entra: EntraConfig): Promise<oidc.Configuration> {
	const cacheKey = `${entra.tenantId}|${entra.clientId}|${entra.certPath}`;
	if (cached?.key === cacheKey) return cached.config;
	const { key, x5tS256 } = await loadClientCertificate(readFileSync(entra.certPath, 'utf8'));
	const config = await oidc.discovery(
		new URL(`https://login.microsoftonline.com/${entra.tenantId}/v2.0`),
		entra.clientId,
		undefined,
		oidc.PrivateKeyJwt(key, {
			[oidc.modifyAssertion]: (header) => {
				header['x5t#S256'] = x5tS256;
			}
		}),
		{ timeout: 10 }
	);
	cached = { key: cacheKey, config };
	return config;
}

export interface GraphMe {
	id: string;
	displayName: string | null;
	mail: string | null;
	userPrincipalName: string;
	accountEnabled?: boolean;
}

async function graphGet<T>(url: string, accessToken: string): Promise<T> {
	if (!url.startsWith(`${GRAPH}/`)) throw new Error('Unerwartete Graph-Adresse');
	const res = await fetch(url, {
		headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
		signal: AbortSignal.timeout(10_000),
		redirect: 'error'
	});
	if (!res.ok) throw new Error(`Graph antwortet mit ${res.status}`);
	return (await res.json()) as T;
}

export function fetchMe(accessToken: string): Promise<GraphMe> {
	return graphGet<GraphMe>(
		`${GRAPH}/me?$select=id,displayName,mail,userPrincipalName,accountEnabled`,
		accessToken
	);
}

/** Alle Gruppen-IDs der Person, auch über verschachtelte Gruppen (höchstens 50 Seiten). */
export async function fetchGroupIds(accessToken: string): Promise<string[]> {
	const ids: string[] = [];
	let url: string | undefined =
		`${GRAPH}/me/transitiveMemberOf/microsoft.graph.group?$select=id&$top=999`;
	for (let page = 0; url && page < 50; page++) {
		const body: { value: { id: string }[]; '@odata.nextLink'?: string } = await graphGet(
			url,
			accessToken
		);
		ids.push(...body.value.map((g) => g.id.toLowerCase()));
		url = body['@odata.nextLink'];
	}
	return ids;
}

/** Nur relative Ziele innerhalb der App zulassen (kein Open Redirect). */
export function safeReturnTo(value: string | null | undefined): string {
	return safeTarget(value, 2000);
}
