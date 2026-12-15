/**
 * Web-Push (Spec Kap. 7, Etappe 3b) mit `web-push` (RFC 8030/8291/8292).
 * - Geräte melden sich auf der Seite „Benachrichtigungen“ an; „nur bis zum
 *   Abmelden“ hängt die Anmeldung an die Sitzung (für geteilte Geräte).
 * - Nur Adressen bekannter Push-Dienste (Schutz vor SSRF), keine Weiterleitung.
 * - VAPID-Schlüssel erzeugt die App selbst, privat mit ENCRYPTION_KEY verschlüsselt.
 * - Der Worker sendet ausstehende Benachrichtigungen; Text wie in der App
 *   (ohne Inhalte und Namen), Ende-zu-Ende verschlüsselt, deklaratives Format.
 * Alles über die Besitzer-Verbindung mit fester Person; die App-Rolle hat
 * keinen Zugriff auf die Anmeldungen.
 */
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { generateVAPIDKeys, sendNotification, type RequestOptions } from 'web-push';
import { audit } from './audit.ts';
import { decryptSecret, encryptSecret } from './crypto.ts';
import { db } from './db/index.ts';
import { appSettings, notifications, pushSubscriptions } from './db/schema.ts';

const VAPID_KEY = 'push.vapid';
export const MAX_DEVICES = 10;
const MAX_FAILURES = 5;
/** Ältere ausstehende Hinweise werden nicht mehr als Push gesendet */
const PUSH_MAX_AGE_MS = 24 * 3600_000;
const BATCH = 50;

/**
 * Bekannte Push-Dienste der Browser (Chrome/Android, Firefox, Safari/iOS, Edge).
 * Andere Adressen werden abgelehnt: der Server würde sonst beliebige Ziele aufrufen.
 */
const PUSH_HOSTS = [
	/^fcm\.googleapis\.com$/,
	/^updates\.push\.services\.mozilla\.com$/,
	/^web\.push\.apple\.com$/,
	/^[a-z0-9-]{1,63}\.push\.apple\.com$/,
	/^[a-z0-9-]{1,63}\.notify\.windows\.com$/
];

export interface SubscriptionInput {
	endpoint: string;
	p256dh: string;
	auth: string;
}

function b64urlBytes(v: string, len: number): boolean {
	if (!/^[A-Za-z0-9_-]+$/.test(v)) return false;
	return Buffer.from(v, 'base64url').length === len;
}

/** Anmeldung prüfen: https, bekannter Dienst, Standardport, Schlüssel in richtiger Länge. */
export function validSubscription(s: SubscriptionInput): boolean {
	if (s.endpoint.length > 1000) return false;
	let u: URL;
	try {
		u = new URL(s.endpoint);
	} catch {
		return false;
	}
	if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
	if (!PUSH_HOSTS.some((h) => h.test(u.hostname))) return false;
	// P-256-Schlüssel unkomprimiert (65 Byte, beginnt mit 0x04), Auth-Geheimnis 16 Byte
	if (!b64urlBytes(s.p256dh, 65) || Buffer.from(s.p256dh, 'base64url')[0] !== 4) return false;
	return b64urlBytes(s.auth, 16);
}

interface Vapid {
	publicKey: string;
	privateKey: string;
}
let vapidCache: Vapid | null = null;

/** VAPID-Schlüssel lesen bzw. einmalig erzeugen (gleichzeitig: der erste gewinnt). */
export async function vapidKeys(): Promise<Vapid> {
	if (vapidCache) return vapidCache;
	const read = async () => {
		const [row] = await db.select().from(appSettings).where(eq(appSettings.key, VAPID_KEY));
		return row?.value as { publicKey: string; privateEnc: string } | undefined;
	};
	let v = await read();
	if (!v) {
		const k = generateVAPIDKeys();
		await db
			.insert(appSettings)
			.values({
				key: VAPID_KEY,
				value: {
					publicKey: k.publicKey,
					privateEnc: encryptSecret(Buffer.from(k.privateKey, 'base64url'))
				}
			})
			.onConflictDoNothing();
		v = await read();
		if (!v) throw new Error('VAPID-Schlüssel fehlt');
	}
	vapidCache = {
		publicKey: v.publicKey,
		privateKey: Buffer.from(decryptSecret(v.privateEnc)).toString('base64url')
	};
	return vapidCache;
}

/** Gerät anmelden; dasselbe Gerät (Adresse) geht dabei an die angemeldete Person über. */
export async function subscribe(
	who: { personId: string; ip: string | null },
	sessionId: string | null,
	s: SubscriptionInput
): Promise<boolean> {
	if (!validSubscription(s)) return false;
	await db.transaction(async (tx) => {
		await tx
			.insert(pushSubscriptions)
			.values({ personId: who.personId, sessionId, ...s })
			.onConflictDoUpdate({
				target: pushSubscriptions.endpoint,
				set: {
					personId: who.personId,
					sessionId,
					p256dh: s.p256dh,
					auth: s.auth,
					failures: 0,
					createdAt: sql`now()`
				}
			});
		// Höchstens MAX_DEVICES je Person: die ältesten fallen weg
		const extra = await tx
			.select({ id: pushSubscriptions.id })
			.from(pushSubscriptions)
			.where(eq(pushSubscriptions.personId, who.personId))
			.orderBy(desc(pushSubscriptions.createdAt))
			.offset(MAX_DEVICES);
		if (extra.length)
			await tx.delete(pushSubscriptions).where(
				inArray(
					pushSubscriptions.id,
					extra.map((e) => e.id)
				)
			);
	});
	await audit({
		category: 'security',
		action: 'push.subscribe',
		actorId: who.personId,
		details: { bisAbmelden: sessionId !== null, dienst: new URL(s.endpoint).hostname },
		ip: who.ip
	});
	return true;
}

export async function unsubscribe(personId: string, endpoint: string): Promise<void> {
	await db
		.delete(pushSubscriptions)
		.where(and(eq(pushSubscriptions.personId, personId), eq(pushSubscriptions.endpoint, endpoint)));
}

export async function unsubscribeAll(who: {
	personId: string;
	ip: string | null;
}): Promise<number> {
	const r = await db
		.delete(pushSubscriptions)
		.where(eq(pushSubscriptions.personId, who.personId))
		.returning({ id: pushSubscriptions.id });
	await audit({
		category: 'security',
		action: 'push.unsubscribe_all',
		actorId: who.personId,
		details: { count: r.length },
		ip: who.ip
	});
	return r.length;
}

/** Eigene Geräte (ohne Adressen): Zahl und ob das gegebene Gerät dabei ist. */
export async function devices(personId: string, endpoint?: string) {
	const rows = await db
		.select({ endpoint: pushSubscriptions.endpoint, sessionId: pushSubscriptions.sessionId })
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.personId, personId));
	const mine = endpoint ? rows.find((r) => r.endpoint === endpoint) : undefined;
	return {
		count: rows.length,
		thisDevice: mine ? (mine.sessionId ? 'sitzung' : 'dauerhaft') : null
	} as const;
}

/** Inhalt im deklarativen Format (Declarative Web Push), sonst vom Service Worker angezeigt. */
export function payload(label: string, link: string, origin: string): string {
	return JSON.stringify({
		web_push: 8030,
		notification: {
			title: 'Bestand',
			body: label,
			navigate: new URL(link, origin).href,
			lang: 'de',
			tag: link
		}
	});
}

type Sender = (
	sub: { endpoint: string; keys: { p256dh: string; auth: string } },
	body: string,
	opts: RequestOptions
) => Promise<unknown>;

/**
 * Ausstehende Benachrichtigungen als Push senden (Worker, alle paar Sekunden).
 * Jede Benachrichtigung wird höchstens einmal je Auffrischung gesendet.
 */
export async function sendPending(
	origin: string,
	send: Sender = (s, b, o) => sendNotification(s, b, o)
): Promise<{ sent: number; removed: number }> {
	const cutoff = new Date(Date.now() - PUSH_MAX_AGE_MS);
	// Zu alte nicht mehr senden
	await db
		.update(notifications)
		.set({ pushPending: false })
		.where(and(eq(notifications.pushPending, true), lt(notifications.createdAt, cutoff)));
	const due = await db.transaction(async (tx) => {
		const rows = await tx
			.select({
				id: notifications.id,
				personId: notifications.personId,
				label: notifications.label,
				link: notifications.link
			})
			.from(notifications)
			.where(and(eq(notifications.pushPending, true), sql`${notifications.readAt} is null`))
			.orderBy(asc(notifications.createdAt))
			.limit(BATCH)
			.for('update', { skipLocked: true });
		if (rows.length)
			await tx
				.update(notifications)
				.set({ pushPending: false })
				.where(
					inArray(
						notifications.id,
						rows.map((r) => r.id)
					)
				);
		return rows;
	});
	if (!due.length) return { sent: 0, removed: 0 };
	const subs = await db
		.select()
		.from(pushSubscriptions)
		.where(inArray(pushSubscriptions.personId, [...new Set(due.map((d) => d.personId))]));
	if (!subs.length) return { sent: 0, removed: 0 };
	const v = await vapidKeys();
	const opts: RequestOptions = {
		vapidDetails: { subject: origin, publicKey: v.publicKey, privateKey: v.privateKey },
		TTL: 24 * 3600,
		urgency: 'normal',
		timeout: 10_000
	};
	let sent = 0;
	let removed = 0;
	for (const n of due) {
		const body = payload(n.label, n.link, origin);
		for (const s of subs.filter((x) => x.personId === n.personId)) {
			if (!validSubscription(s)) {
				await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
				removed++;
				continue;
			}
			try {
				await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, opts);
				sent++;
				await db
					.update(pushSubscriptions)
					.set({ lastSuccessAt: sql`now()`, failures: 0 })
					.where(eq(pushSubscriptions.id, s.id));
			} catch (err) {
				const status = (err as { statusCode?: number }).statusCode;
				// 404/410: Gerät hat Push abgemeldet; sonst nach MAX_FAILURES entfernen
				if (status === 404 || status === 410 || s.failures + 1 >= MAX_FAILURES) {
					await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
					removed++;
				} else {
					await db
						.update(pushSubscriptions)
						.set({ failures: sql`${pushSubscriptions.failures} + 1` })
						.where(eq(pushSubscriptions.id, s.id));
				}
				console.error('Push fehlgeschlagen:', status ?? (err instanceof Error ? err.name : ''));
			}
		}
	}
	return { sent, removed };
}
