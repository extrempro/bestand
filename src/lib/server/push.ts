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
import { appName } from './marke.ts';
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { generateVAPIDKeys, sendNotification, type RequestOptions } from 'web-push';
import { audit } from './audit.ts';
import { deleteExpiredSessions } from './auth/session.ts';
import { decryptSecret, encryptSecret } from './crypto.ts';
import { db } from './db/index.ts';
import { appSettings, notifications, persons, pushSubscriptions } from './db/schema.ts';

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
	// WNS (Edge/Windows): eine Ebene, ohne Punycode und ohne Bindestrich am Rand
	/^(?!xn--)[a-z0-9]+(?:-[a-z0-9]+)*\.notify\.windows\.com$/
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
	// nur ASCII ohne Leer- und Steuerzeichen; die Adresse muss schon in Normalform
	// sein (so liefern sie die Browser), damit gleiche Ziele gleich gespeichert werden
	if (!/^[\x21-\x7e]+$/.test(s.endpoint)) return false;
	let u: URL;
	try {
		u = new URL(s.endpoint);
	} catch {
		return false;
	}
	if (u.href !== s.endpoint) return false;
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
): Promise<'ok' | 'ungueltig' | 'fremd'> {
	if (!validSubscription(s)) return 'ungueltig';
	let vorher: string | null = null;
	const r = await db.transaction(async (tx) => {
		const [alt] = await tx
			.select({
				personId: pushSubscriptions.personId,
				p256dh: pushSubscriptions.p256dh,
				auth: pushSubscriptions.auth
			})
			.from(pushSubscriptions)
			.where(eq(pushSubscriptions.endpoint, s.endpoint))
			.for('update');
		if (alt) {
			// Übernahme nur mit denselben Schlüsseln: Nachweis, dass es dasselbe
			// Browser-Abo ist (geteiltes Gerät), nicht nur die Adresse bekannt ist
			if (alt.p256dh !== s.p256dh || alt.auth !== s.auth) return 'fremd' as const;
			if (alt.personId !== who.personId) vorher = alt.personId;
			await tx
				.update(pushSubscriptions)
				.set({ personId: who.personId, sessionId, failures: 0, createdAt: sql`now()` })
				.where(eq(pushSubscriptions.endpoint, s.endpoint));
		} else {
			await tx.insert(pushSubscriptions).values({ personId: who.personId, sessionId, ...s });
		}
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
		return 'ok' as const;
	});
	if (r !== 'ok') return r;
	await audit({
		category: 'security',
		action: 'push.subscribe',
		actorId: who.personId,
		details: {
			bisAbmelden: sessionId !== null,
			dienst: new URL(s.endpoint).hostname,
			...(vorher ? { uebernommenVon: vorher } : {})
		},
		ip: who.ip
	});
	return 'ok';
}

export async function unsubscribe(
	who: { personId: string; ip: string | null },
	endpoint: string
): Promise<void> {
	const r = await db
		.delete(pushSubscriptions)
		.where(
			and(eq(pushSubscriptions.personId, who.personId), eq(pushSubscriptions.endpoint, endpoint))
		)
		.returning({ id: pushSubscriptions.id });
	if (r.length)
		await audit({
			category: 'security',
			action: 'push.unsubscribe',
			actorId: who.personId,
			details: {},
			ip: who.ip
		});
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
export function payload(label: string, link: string, origin: string, title = 'Bestand'): string {
	return JSON.stringify({
		web_push: 8030,
		notification: {
			title,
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
	// Abgelaufene Sitzungen zuerst löschen: an sie gebundene Anmeldungen
	// („nur bis zum Abmelden“) fallen per Cascade weg, bevor gesendet wird
	await deleteExpiredSessions();
	const cutoff = new Date(Date.now() - PUSH_MAX_AGE_MS);
	// Zu alte nicht mehr senden
	await db
		.update(notifications)
		.set({ pushPending: false })
		.where(and(eq(notifications.pushPending, true), lt(notifications.createdAt, cutoff)));
	// Schlüssel vor dem Markieren laden: scheitert das, bleibt alles ausstehend
	const v = await vapidKeys();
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
	// Nur aktive Personen
	const subs = await db
		.select({
			id: pushSubscriptions.id,
			personId: pushSubscriptions.personId,
			endpoint: pushSubscriptions.endpoint,
			p256dh: pushSubscriptions.p256dh,
			auth: pushSubscriptions.auth,
			failures: pushSubscriptions.failures
		})
		.from(pushSubscriptions)
		.innerJoin(
			persons,
			and(eq(persons.id, pushSubscriptions.personId), eq(persons.status, 'active'))
		)
		.where(inArray(pushSubscriptions.personId, [...new Set(due.map((d) => d.personId))]));
	if (!subs.length) return { sent: 0, removed: 0 };
	const opts: RequestOptions = {
		vapidDetails: { subject: origin, publicKey: v.publicKey, privateKey: v.privateKey },
		TTL: 24 * 3600,
		urgency: 'normal',
		timeout: 10_000
	};
	const titel = (await appName()).name;
	const gone = new Set<string>();
	let sent = 0;
	const remove = async (id: string) => {
		gone.add(id);
		await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
	};
	for (let k = 0; k < due.length; k++) {
		const n = due[k];
		const body = payload(n.label, n.link, origin, titel);
		for (const s of subs.filter((x) => x.personId === n.personId && !gone.has(x.id))) {
			if (!validSubscription(s)) {
				await remove(s.id);
				continue;
			}
			try {
				await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, opts);
				sent++;
				s.failures = 0;
				await db
					.update(pushSubscriptions)
					.set({ lastSuccessAt: sql`now()`, failures: 0 })
					.where(eq(pushSubscriptions.id, s.id));
			} catch (err) {
				const status = (err as { statusCode?: number }).statusCode;
				if (typeof status !== 'number') {
					// Eigener Fehler (Netz, DNS, Proxy, Einstellung): nicht dem Gerät
					// anrechnen; Rest wieder ausstehend lassen und den Lauf beenden
					await db
						.update(notifications)
						.set({ pushPending: true })
						.where(
							inArray(
								notifications.id,
								due.slice(k).map((d) => d.id)
							)
						);
					console.error('Push nicht möglich:', err instanceof Error ? err.name : '');
					return { sent, removed: gone.size };
				}
				// 404/410: Gerät hat Push abgemeldet; sonst nach MAX_FAILURES entfernen
				s.failures += 1;
				if (status === 404 || status === 410 || s.failures >= MAX_FAILURES) await remove(s.id);
				else
					await db
						.update(pushSubscriptions)
						.set({ failures: s.failures })
						.where(eq(pushSubscriptions.id, s.id));
				console.error('Push fehlgeschlagen:', status);
			}
		}
	}
	return { sent, removed: gone.size };
}

/** Aufräumen (Worker, täglich): Geräte gesperrter Personen und lange ohne Erfolg. */
export const KEEP_IDLE_DAYS = 180;
export async function deleteStaleSubscriptions(now = new Date()): Promise<number> {
	const cutoff = new Date(now.getTime() - KEEP_IDLE_DAYS * 86_400_000);
	const rows = await db
		.delete(pushSubscriptions)
		.where(
			or(
				sql`${pushSubscriptions.personId} in (select id from person where status <> 'active')`,
				and(
					lt(pushSubscriptions.createdAt, cutoff),
					or(isNull(pushSubscriptions.lastSuccessAt), lt(pushSubscriptions.lastSuccessAt, cutoff))
				)
			)
		)
		.returning({ id: pushSubscriptions.id });
	return rows.length;
}
