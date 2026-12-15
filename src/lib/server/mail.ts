/**
 * Mailversand (Etappe 4a, Spec Kap. 7): Der Server legt Mails in `mail_outbox`
 * ab, der Worker sendet sie über Microsoft Graph aus dem Funktionspostfach
 * (`MAIL_SENDER`). Die App meldet sich mit demselben Zertifikat an wie bei der
 * Anmeldung (Client Credentials). Das Senderecht kommt nur aus RBAC für
 * Anwendungen in Exchange, beschränkt auf das Funktionspostfach – keine
 * Entra-Berechtigung `Mail.Send` (gälte für alle Postfächer). Nur Text, nur an Domains aus
 * `MAIL_ALLOWED_DOMAINS`, keine Weiterleitungen, feste Adresse von Graph.
 */
import { and, asc, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';
import * as oidc from 'openid-client';
import { audit } from './audit.ts';
import { getEntraConfig, getOidcConfiguration, type EntraConfig } from './auth/entra.ts';
import { db } from './db/index.ts';
import { mailOutbox } from './db/schema.ts';

const GRAPH = 'https://graph.microsoft.com/v1.0';
/** Nach so vielen Versuchen gilt eine Mail als gescheitert */
export const MAX_ATTEMPTS = 8;
/** Gesendete und gescheiterte Mails werden danach gelöscht */
export const KEEP_DAYS = 30;
const BATCH = 20;

const ADDRESS = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+)$/;
const DOMAIN = /^[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+$/;

export interface MailConfig {
	sender: string;
	domains: string[];
	entra: EntraConfig;
}

/** Erlaubte Domains, klein geschrieben; ungültige Einträge werden abgelehnt. */
export function parseDomains(raw: string | undefined): string[] {
	const list = (raw ?? '')
		.split(',')
		.map((d) => d.trim().toLowerCase())
		.filter(Boolean);
	for (const d of list)
		if (!DOMAIN.test(d)) throw new Error(`MAIL_ALLOWED_DOMAINS: ungültige Domain „${d}“`);
	return list;
}

/** Normalform einer Adresse, wenn sie auf einer erlaubten Domain liegt; sonst null. */
export function allowedAddress(raw: string | null | undefined, domains: string[]): string | null {
	const a = raw?.trim().toLowerCase() ?? '';
	const m = ADDRESS.exec(a);
	if (!m || a.length > 254 || a.includes('..')) return null;
	return domains.includes(m[1]) ? a : null;
}

/**
 * Zustand der Einrichtung für das Log des Workers; wirft nie. Fehlerhafte
 * Angaben schalten nur den Mailversand ab, nicht den Worker.
 */
export function describeMailConfig(env = process.env): { cfg: MailConfig | null; message: string } {
	try {
		const cfg = getMailConfig(env);
		if (cfg) return { cfg, message: `Mail: aktiv, an ${cfg.domains.length} erlaubte Domain(s).` };
		const domains = parseDomains(env.MAIL_ALLOWED_DOMAINS);
		if (env.MAIL_SENDER?.trim() && domains.length && !allowedAddress(env.MAIL_SENDER, domains))
			return {
				cfg: null,
				message: 'Mail: MAIL_SENDER liegt nicht in MAIL_ALLOWED_DOMAINS, kein Versand.'
			};
		return {
			cfg: null,
			message: 'Mail: nicht eingerichtet (MAIL_SENDER, MAIL_ALLOWED_DOMAINS, Entra), kein Versand.'
		};
	} catch (err) {
		return {
			cfg: null,
			message: `Mail: ${err instanceof Error ? err.message : 'Fehler'} – kein Versand.`
		};
	}
}

/** null, wenn Mail nicht eingerichtet ist (dann nur Hinweise in der App). */
export function getMailConfig(env = process.env): MailConfig | null {
	const entra = getEntraConfig(env);
	const domains = parseDomains(env.MAIL_ALLOWED_DOMAINS);
	const sender = allowedAddress(env.MAIL_SENDER, domains);
	if (!entra || !sender || !domains.length) return null;
	return { sender, domains, entra };
}

// Steuerzeichen gezielt entfernen (im Betreff alle, im Text alle außer \n)
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]+/g;
// eslint-disable-next-line no-control-regex
const CONTROL_KEEP_NL = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

/** Betreff einzeilig und begrenzt, Text begrenzt (keine Steuerzeichen außer Zeilenumbruch). */
export function cleanSubject(s: string): string {
	return s.replace(CONTROL, ' ').trim().slice(0, 120);
}
export function cleanBody(s: string): string {
	return s.replace(/\r\n?/g, '\n').replace(CONTROL_KEEP_NL, '').slice(0, 10_000);
}

/**
 * Mails ablegen (Besitzer-Verbindung). Adressen außerhalb der erlaubten Domains
 * werden still übergangen; ohne Einrichtung wird nichts abgelegt.
 */
export async function queueMail(
	to: (string | null | undefined)[],
	m: { kind: string; subject: string; body: string },
	cfg = describeMailConfig().cfg
): Promise<number> {
	if (!cfg) return 0;
	const addresses = [
		...new Set(to.map((a) => allowedAddress(a, cfg.domains)).filter((a) => a !== null))
	];
	if (!addresses.length) return 0;
	const subject = cleanSubject(m.subject);
	const body = cleanBody(m.body);
	if (!subject || !body) throw new Error('Mail ohne Betreff oder Text');
	await db
		.insert(mailOutbox)
		.values(addresses.map((toAddress) => ({ kind: m.kind, toAddress, subject, body })));
	return addresses.length;
}

export type Transport = (
	cfg: MailConfig,
	mail: { to: string; subject: string; body: string }
) => Promise<{ ok: true } | { ok: false; code: string; retry: boolean }>;

let token: { value: string; until: number; key: string } | null = null;

async function accessToken(cfg: MailConfig): Promise<string> {
	const key = `${cfg.entra.tenantId}|${cfg.entra.clientId}`;
	if (token && token.key === key && token.until > Date.now() + 60_000) return token.value;
	const config = await getOidcConfiguration(cfg.entra);
	const r = await oidc.clientCredentialsGrant(config, {
		scope: 'https://graph.microsoft.com/.default'
	});
	token = { value: r.access_token, until: Date.now() + (r.expires_in ?? 600) * 1000, key };
	return r.access_token;
}

/** Versand über Graph `sendMail` (ohne Kopie in „Gesendete Elemente“). */
export const graphTransport: Transport = async (cfg, mail) => {
	let bearer: string;
	try {
		bearer = await accessToken(cfg);
	} catch {
		return { ok: false, code: 'token', retry: true };
	}
	try {
		const res = await fetch(`${GRAPH}/users/${encodeURIComponent(cfg.sender)}/sendMail`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				message: {
					subject: mail.subject,
					body: { contentType: 'Text', content: mail.body },
					toRecipients: [{ emailAddress: { address: mail.to } }]
				},
				saveToSentItems: false
			}),
			signal: AbortSignal.timeout(15_000),
			redirect: 'error'
		});
		await res.body?.cancel();
		if (res.status === 202) return { ok: true };
		if (res.status === 401) token = null;
		// 4xx außer 401/408/429: nicht wiederholen (Rechte, Adresse); sonst später erneut
		const retry = res.status >= 500 || [401, 408, 429].includes(res.status);
		return { ok: false, code: `graph-${res.status}`, retry };
	} catch {
		return { ok: false, code: 'netz', retry: true };
	}
};

/** Wartezeit bis zum nächsten Versuch: 1, 2, 4 … Minuten, höchstens 2 Stunden. */
export function backoffMs(attempts: number): number {
	return Math.min(2 ** Math.max(0, attempts - 1) * 60_000, 2 * 3_600_000);
}

/** Fällige Mails senden (Worker). */
export async function sendDue(
	cfg = getMailConfig(),
	send: Transport = graphTransport
): Promise<{ sent: number; failed: number }> {
	if (!cfg) return { sent: 0, failed: 0 };
	// Abholen und reservieren in einer Transaktion: parallel laufende Worker greifen nicht doppelt zu
	const due = await db.transaction(async (tx) => {
		const rows = await tx
			.select()
			.from(mailOutbox)
			.where(
				and(
					isNull(mailOutbox.sentAt),
					isNull(mailOutbox.failedAt),
					lte(mailOutbox.nextAttemptAt, sql`now()`)
				)
			)
			.orderBy(asc(mailOutbox.nextAttemptAt))
			.limit(BATCH)
			.for('update', { skipLocked: true });
		for (const r of rows)
			await tx
				.update(mailOutbox)
				.set({
					attempts: r.attempts + 1,
					nextAttemptAt: new Date(Date.now() + backoffMs(r.attempts + 1))
				})
				.where(eq(mailOutbox.id, r.id));
		return rows;
	});
	let sent = 0;
	let failed = 0;
	for (const m of due) {
		try {
			// Empfänger erneut prüfen: Domains können sich seit dem Ablegen geändert haben
			const to = allowedAddress(m.toAddress, cfg.domains);
			const r = to
				? await send(cfg, { to, subject: m.subject, body: m.body })
				: ({ ok: false, code: 'domain', retry: false } as const);
			if (r.ok) {
				sent++;
				await db
					.update(mailOutbox)
					.set({ sentAt: sql`now()`, lastError: null })
					.where(eq(mailOutbox.id, m.id));
				await audit({
					category: 'admin',
					action: 'mail.sent',
					entityType: 'mail',
					entityId: m.id,
					details: { kind: m.kind, domain: m.toAddress.split('@')[1] }
				});
			} else {
				const final = !r.retry || m.attempts + 1 >= MAX_ATTEMPTS;
				if (final) failed++;
				await db
					.update(mailOutbox)
					.set({ lastError: r.code, ...(final ? { failedAt: sql`now()` } : {}) })
					.where(eq(mailOutbox.id, m.id));
				if (final)
					await audit({
						category: 'admin',
						action: 'mail.failed',
						entityType: 'mail',
						entityId: m.id,
						details: { kind: m.kind, code: r.code }
					});
			}
		} catch (err) {
			// Diese Mail bleibt reserviert und kommt nach der Wartezeit erneut dran
			console.error('Mail: Versand abgebrochen:', err instanceof Error ? err.name : '');
		}
	}
	return { sent, failed };
}

/** Mails nach KEEP_DAYS löschen, ob gesendet, gescheitert oder liegen geblieben (tägliches Aufräumen). */
export async function deleteOldMails(): Promise<number> {
	const before = sql`now() - ${`${KEEP_DAYS} days`}::interval`;
	const r = await db.delete(mailOutbox).where(
		or(
			lt(mailOutbox.sentAt, before),
			lt(mailOutbox.failedAt, before),
			// auch nie versandte (z. B. Mail inzwischen abgeschaltet)
			lt(mailOutbox.createdAt, before)
		)
	);
	return (r as unknown as { count?: number }).count ?? 0;
}
