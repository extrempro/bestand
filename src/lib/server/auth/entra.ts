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

async function graphGet<T>(
	url: string,
	accessToken: string,
	extra: Record<string, string> = {}
): Promise<T> {
	if (!url.startsWith(`${GRAPH}/`)) throw new Error('Unerwartete Graph-Adresse');
	const res = await fetch(url, {
		headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', ...extra },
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

/**
 * Suche im Verzeichnis (seit 0.60.0) mit eigenem Token der App (Client-Credentials,
 * Anwendungsrecht User.ReadBasic.All): nur Name und Mail, aktive Konten, höchstens 10.
 * Der Suchtext wird vorher auf Buchstaben, Ziffern und wenige Zeichen begrenzt.
 */
export interface Verzeichniseintrag {
	oid: string;
	name: string;
	mail: string;
}

let appToken: { key: string; token: string; bis: number } | null = null;

async function appAccessToken(entra: EntraConfig): Promise<string> {
	const key = `${entra.tenantId}|${entra.clientId}`;
	if (appToken?.key === key && appToken.bis > Date.now() + 60_000) return appToken.token;
	const config = await getOidcConfiguration(entra);
	const t = await oidc.clientCredentialsGrant(config, {
		scope: 'https://graph.microsoft.com/.default'
	});
	appToken = {
		key,
		token: t.access_token,
		bis: Date.now() + Math.max(60, Math.min(t.expires_in ?? 600, 3600)) * 1000
	};
	return appToken.token;
}

/** Suchtext für Graph: 3–60 Zeichen aus Buchstaben, Ziffern, Leerzeichen und . @ - _ ' */
export function verzeichnisSuchtext(q: string): string | null {
	const t = q.normalize('NFKC').trim().replace(/\s+/g, ' ');
	if ([...t].length < 3 || [...t].length > 60) return null;
	if (!/^[\p{L}\p{N} .@_'-]+$/u.test(t)) return null;
	return t;
}

export async function sucheImVerzeichnis(q: string): Promise<Verzeichniseintrag[]> {
	const entra = getEntraConfig();
	const text = verzeichnisSuchtext(q);
	if (!entra || !text) return [];
	const token = await appAccessToken(entra);
	// $search braucht "Feld:Wert"; Anführungszeichen und Backslash sind oben ausgeschlossen
	const such = encodeURIComponent(`"displayName:${text}" OR "mail:${text}"`);
	// Nur Felder des Basisprofils (User.ReadBasic.All); accountEnabled gehört nicht dazu.
	// Deaktivierte Konten können erscheinen, sich aber nicht anmelden.
	const body = await graphGet<{ value: GraphMe[] }>(
		`${GRAPH}/users?$search=${such}&$select=id,displayName,mail,userPrincipalName&$top=20&$count=true`,
		token,
		{ ConsistencyLevel: 'eventual' }
	);
	return (
		body.value
			// Gastkonten anderer Mandanten (#EXT#) nicht anbieten
			.filter((u) => !String(u.userPrincipalName ?? '').includes('#EXT#'))
			.map((u) => ({
				oid: String(u.id).toLowerCase(),
				name: (u.displayName ?? '').trim().slice(0, 200),
				mail: (u.mail ?? u.userPrincipalName ?? '').trim().slice(0, 320)
			}))
			.filter((u) => guidOrNull(u.oid) && u.name && /^[^\s@]+@[^\s@]+$/.test(u.mail))
			.slice(0, 10)
	);
}

/** Höchstens so viele Konten je Abgleich (ein Aufruf je Konto) */
const ABGLEICH_MAX = 20_000;

/**
 * Welche dieser Objekt-IDs gibt es im Verzeichnis nicht mehr (seit 0.67.0)? Mit demselben
 * Leserecht wie die Suche. Nur die eindeutige Antwort „Request_ResourceNotFound“ zählt als
 * fehlend; jeder andere Fehler bricht ab. Nur deaktivierte Konten erkennt das Basisprofil
 * nicht, sie gelten als vorhanden. null = Entra nicht eingerichtet.
 */
export async function fehlendeKonten(oids: string[]): Promise<Set<string> | null> {
	const entra = getEntraConfig();
	if (!entra) return null;
	if (oids.length > ABGLEICH_MAX) throw new Error('Zu viele Konten für den Abgleich');
	const fehlen = new Set<string>();
	for (const oid of oids) {
		if (!guidOrNull(oid)) throw new Error('Ungültige Objekt-ID');
		const abruf = async () =>
			fetch(`${GRAPH}/users/${oid}?$select=id`, {
				headers: {
					Authorization: `Bearer ${await appAccessToken(entra)}`,
					Accept: 'application/json'
				},
				signal: AbortSignal.timeout(10_000),
				redirect: 'error'
			});
		let res = await abruf();
		// gedrosselt: höchstens dreimal warten, dann bricht der Abgleich ab
		for (let i = 0; res.status === 429 && i < 3; i++) {
			const s = Number(res.headers.get('retry-after') ?? 5);
			await new Promise((r) => setTimeout(r, Math.min(Number.isFinite(s) ? s : 5, 60) * 1000));
			res = await abruf();
		}
		const body = (await res.json().catch(() => null)) as {
			id?: unknown;
			error?: { code?: unknown };
		} | null;
		if (res.ok && String(body?.id).toLowerCase() === oid.toLowerCase()) continue;
		if (res.status === 404 && body?.error?.code === 'Request_ResourceNotFound') {
			fehlen.add(oid);
			continue;
		}
		throw new Error(`Graph antwortet mit ${res.status}`);
	}
	return fehlen;
}
