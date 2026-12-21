/**
 * Gäste (seit 0.62.0, Spec „Gäste“): Personen ohne Konto bei Microsoft, eingeladen von der
 * Bereichsverwaltung. Rolle „Gast“ (nur lesen, keine Namen anderer, keine Exporte,
 * Merklisten oder Belege), Zugang höchstens 6 Monate.
 *
 * Ablauf: Einladen legt das Gastkonto (oder nutzt das vorhandene), die Rolle im Bereich und
 * einen einmal gültigen Link (72 Stunden) an. Die Bereichsverwaltung gibt den Link selbst
 * weiter; die App verschickt keine Mail. Auf der Einrichtungsseite setzt der Gast ein Passwort
 * und verbindet eine Authenticator-App (TOTP). Anmelden dann mit Mail, Passwort und Code.
 */
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { audit } from './audit.ts';
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from './crypto.ts';
import { db } from './db/index.ts';
import {
	APP_GRANT,
	areas,
	guestInvites,
	localCredentials,
	personAreaRoles,
	persons,
	sessions
} from './db/schema.ts';
import { burnPasswordTime, hashPassword, verifyPassword } from './auth/password.ts';
import { generateTotpKey, totpUri, verifyTotpStep } from './auth/totp.ts';
import { ablaufAus, datumKurz, eigeneVerwaltungBis, istSystemAdmin, type Who } from './personen.ts';
import { encodeBase32NoPadding } from '@oslojs/encoding';

/** Höchstens so lange ab heute (6 Monate) */
export const GAST_MAX_TAGE = 183;
/** Einladungslink gilt so lange */
export const EINLADUNG_STUNDEN = 72;
export const PASSWORT_MIN = 12;
const PASSWORT_MAX = 200;

const MAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function gastMail(v: string): string | null {
	const m = v.trim().toLowerCase();
	return m.length <= 254 && MAIL.test(m) && !m.includes('..') ? m : null;
}

export function gastName(v: string): string | null {
	const n = v.normalize('NFKC').replace(/\s+/g, ' ').trim();
	if (n.length < 2 || n.length > 100) return null;
	// keine Steuer- und Formatzeichen
	if (/[\p{C}]/u.test(n)) return null;
	return n;
}

/** Ende des Zugangs: Pflicht, Ende des Tages in Berlin, höchstens 6 Monate ab heute */
export function gastBis(v: string): Date | 'ungueltig' {
	const bis = ablaufAus(v);
	if (!bis || bis === 'ungueltig') return 'ungueltig';
	if (bis.getTime() > Date.now() + (GAST_MAX_TAGE + 1) * 86_400_000) return 'ungueltig';
	return bis;
}

export type EinladenErgebnis =
	| { ok: true; personId: string; neu: boolean; link: string | null }
	| { ok: false; fehler: string; feld?: 'name' | 'mail' | 'bis' };

/**
 * Gast einladen oder einem vorhandenen Gast die Rolle in diesem Bereich geben. Einen neuen
 * Link gibt es, wenn der Gast noch nicht eingerichtet ist oder `neuEinrichten` gesetzt ist
 * (dann gelten Passwort und Authenticator nicht mehr, alle Sitzungen enden). `link` ist das
 * Token für `/gast/<token>`; es wird nur dieses eine Mal zurückgegeben.
 */
export async function gastEinladen(
	who: Who,
	input: { areaId: string; name: string; mail: string; bis: string; neuEinrichten: boolean }
): Promise<EinladenErgebnis> {
	const name = gastName(input.name);
	if (!name) return { ok: false, feld: 'name', fehler: 'Bitte einen Namen (2–100 Zeichen).' };
	const mail = gastMail(input.mail);
	if (!mail) return { ok: false, feld: 'mail', fehler: 'Bitte eine gültige Mailadresse.' };
	const bis = gastBis(input.bis);
	if (bis === 'ungueltig')
		return {
			ok: false,
			feld: 'bis',
			fehler: `Bitte ein Datum in der Zukunft, höchstens ${GAST_MAX_TAGE} Tage ab heute.`
		};
	const [area] = await db.select({ id: areas.id }).from(areas).where(eq(areas.id, input.areaId));
	if (!area) return { ok: false, fehler: 'Diesen Bereich gibt es nicht.' };
	if (!(await istSystemAdmin(who.personId))) {
		const eigen = await eigeneVerwaltungBis(who.personId, area.id);
		if (eigen && bis.getTime() > eigen.getTime())
			return {
				ok: false,
				feld: 'bis',
				fehler: `Deine Bereichsverwaltung gilt bis ${datumKurz(eigen)}. Länger kannst du Gäste nicht einladen.`
			};
	}

	const ergebnis = await db.transaction(async (tx): Promise<EinladenErgebnis> => {
		// gleichzeitige Einladungen derselben Mail nacheinander
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'gast:' + mail}))`);
		const [vorhanden] = await tx
			.select({
				id: persons.id,
				anmeldung: persons.authSource,
				status: persons.status,
				accessUntil: persons.accessUntil
			})
			.from(persons)
			.where(sql`lower(${persons.email}) = ${mail}`);
		if (vorhanden && vorhanden.anmeldung !== 'gast')
			return {
				ok: false,
				feld: 'mail',
				fehler:
					'Für diese Mail gibt es schon ein Konto mit Microsoft-Anmeldung. Gib der Person unter „Person hinzufügen“ eine Rolle.'
			};
		if (vorhanden && vorhanden.status !== 'active')
			return {
				ok: false,
				feld: 'mail',
				fehler: 'Dieses Gastkonto ist gesperrt. Ein System-Admin kann es entsperren.'
			};
		let personId: string;
		const neu = !vorhanden;
		if (vorhanden) {
			personId = vorhanden.id;
			// Zugang endet mit der längsten Rolle; abgelaufen → neues Ende
			const ende =
				vorhanden.accessUntil && vorhanden.accessUntil.getTime() > bis.getTime()
					? vorhanden.accessUntil
					: bis;
			await tx.update(persons).set({ accessUntil: ende }).where(eq(persons.id, personId));
		} else {
			const [row] = await tx
				.insert(persons)
				.values({ email: mail, displayName: name, authSource: 'gast', accessUntil: bis })
				.returning({ id: persons.id });
			personId = row.id;
		}
		await tx
			.insert(personAreaRoles)
			.values({
				personId,
				areaId: area.id,
				role: 'gast',
				groupId: APP_GRANT,
				grantedBy: who.personId,
				grantedAt: new Date(),
				validUntil: bis
			})
			.onConflictDoUpdate({
				target: [
					personAreaRoles.personId,
					personAreaRoles.areaId,
					personAreaRoles.role,
					personAreaRoles.groupId
				],
				set: { grantedBy: who.personId, grantedAt: new Date(), validUntil: bis }
			});
		const [cred] = await tx
			.select({ id: localCredentials.personId })
			.from(localCredentials)
			.where(eq(localCredentials.personId, personId));
		let link: string | null = null;
		if (!cred || input.neuEinrichten) {
			if (cred) {
				await tx.delete(localCredentials).where(eq(localCredentials.personId, personId));
				await tx.delete(sessions).where(eq(sessions.personId, personId));
			}
			// ältere Links gelten nicht mehr
			await tx.delete(guestInvites).where(eq(guestInvites.personId, personId));
			link = randomToken(32);
			await tx.insert(guestInvites).values({
				personId,
				tokenHash: sha256Hex(link),
				createdBy: who.personId,
				expiresAt: new Date(Date.now() + EINLADUNG_STUNDEN * 3_600_000)
			});
		}
		return { ok: true, personId, neu, link };
	});
	if (!ergebnis.ok) return ergebnis;
	if (ergebnis.neu)
		await audit({
			category: 'security',
			action: 'person.added',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'person',
			entityId: ergebnis.personId,
			details: { quelle: 'gast' },
			ip: who.ip
		});
	await audit({
		category: 'security',
		action: 'role.granted',
		actorId: who.personId,
		areaId: area.id,
		entityType: 'person',
		entityId: ergebnis.personId,
		details: { role: 'gast', bis: bis.toISOString() },
		ip: who.ip
	});
	if (ergebnis.link)
		await audit({
			category: 'security',
			action: input.neuEinrichten ? 'guest.reset' : 'guest.invited',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'person',
			entityId: ergebnis.personId,
			details: { gueltigStunden: EINLADUNG_STUNDEN },
			ip: who.ip
		});
	return ergebnis;
}

interface OffeneEinladung {
	id: string;
	personId: string;
	name: string;
	mail: string;
	totpKeyEnc: string | null;
}

async function offeneEinladung(token: string): Promise<OffeneEinladung | null> {
	if (!TOKEN.test(token)) return null;
	const [row] = await db
		.select({
			id: guestInvites.id,
			personId: guestInvites.personId,
			name: persons.displayName,
			mail: persons.email,
			totpKeyEnc: guestInvites.totpKeyEnc
		})
		.from(guestInvites)
		.innerJoin(persons, eq(persons.id, guestInvites.personId))
		.where(
			and(
				eq(guestInvites.tokenHash, sha256Hex(token)),
				isNull(guestInvites.usedAt),
				gt(guestInvites.expiresAt, sql`now()`),
				eq(persons.authSource, 'gast'),
				eq(persons.status, 'active'),
				gt(persons.accessUntil, sql`now()`)
			)
		);
	return row ?? null;
}

export interface Einrichtung {
	name: string;
	mail: string;
	/** otpauth://-Adresse für QR-Code und Link */
	uri: string;
	/** Schlüssel zum Abtippen */
	schluessel: string;
}

/**
 * Einrichtungsseite laden. Den TOTP-Schlüssel legt der erste Aufruf an; spätere Aufrufe
 * zeigen denselben (sonst passte der Code nach einem Neuladen nicht mehr).
 */
export async function einrichtungLaden(token: string): Promise<Einrichtung | null> {
	const e = await offeneEinladung(token);
	if (!e) return null;
	let key: Uint8Array;
	if (e.totpKeyEnc) key = decryptSecret(e.totpKeyEnc);
	else {
		const neu = generateTotpKey();
		const [gesetzt] = await db
			.update(guestInvites)
			.set({ totpKeyEnc: encryptSecret(neu) })
			.where(and(eq(guestInvites.id, e.id), isNull(guestInvites.totpKeyEnc)))
			.returning({ enc: guestInvites.totpKeyEnc });
		if (gesetzt) key = neu;
		else {
			// gleichzeitig angelegt: den gespeicherten nehmen
			const [r] = await db
				.select({ enc: guestInvites.totpKeyEnc })
				.from(guestInvites)
				.where(eq(guestInvites.id, e.id));
			if (!r?.enc) return null;
			key = decryptSecret(r.enc);
		}
	}
	return {
		name: e.name,
		mail: e.mail,
		uri: totpUri(key, e.mail),
		schluessel: encodeBase32NoPadding(key)
	};
}

export type EinrichtenErgebnis =
	| { ok: true; personId: string }
	| { ok: false; fehler: string; feld?: 'passwort' | 'code'; ungueltig?: true };

export function passwortFehler(
	passwort: string,
	wiederholung: string,
	mail: string
): string | null {
	if (passwort.length < PASSWORT_MIN)
		return `Das Passwort braucht mindestens ${PASSWORT_MIN} Zeichen.`;
	if (passwort.length > PASSWORT_MAX) return `Höchstens ${PASSWORT_MAX} Zeichen.`;
	if (passwort !== wiederholung) return 'Die beiden Passwörter sind nicht gleich.';
	const lokal = mail.split('@')[0];
	if (
		passwort.trim().toLowerCase() === mail ||
		(lokal.length >= 4 && passwort.toLowerCase().includes(lokal))
	)
		return 'Das Passwort darf die Mailadresse nicht enthalten.';
	return null;
}

/** Passwort und Authenticator festlegen; danach gilt der Link nicht mehr. */
export async function einrichtungAbschliessen(input: {
	token: string;
	passwort: string;
	wiederholung: string;
	code: string;
	ip: string;
}): Promise<EinrichtenErgebnis> {
	const e = await offeneEinladung(input.token);
	if (!e || !e.totpKeyEnc)
		return { ok: false, ungueltig: true, fehler: 'Dieser Link gilt nicht (mehr).' };
	const fehler = passwortFehler(input.passwort, input.wiederholung, e.mail);
	if (fehler) return { ok: false, feld: 'passwort', fehler };
	const key = decryptSecret(e.totpKeyEnc);
	const step = verifyTotpStep(key, input.code, null);
	if (step === null)
		return {
			ok: false,
			feld: 'code',
			fehler: 'Der Code stimmt nicht. Nimm den aktuellen Code aus der Authenticator-App.'
		};
	const passwordHash = await hashPassword(input.passwort);
	const ok = await db.transaction(async (tx) => {
		// einmal gültig, auch bei gleichzeitigen Anfragen
		const [benutzt] = await tx
			.update(guestInvites)
			.set({ usedAt: new Date() })
			.where(and(eq(guestInvites.id, e.id), isNull(guestInvites.usedAt)))
			.returning({ id: guestInvites.id });
		if (!benutzt) return false;
		await tx
			.insert(localCredentials)
			.values({
				personId: e.personId,
				loginName: e.mail,
				passwordHash,
				totpKeyEnc: e.totpKeyEnc!,
				totpLastStep: step
			})
			.onConflictDoUpdate({
				target: localCredentials.personId,
				set: {
					loginName: e.mail,
					passwordHash,
					totpKeyEnc: e.totpKeyEnc!,
					totpLastStep: step,
					updatedAt: new Date()
				}
			});
		await tx.delete(sessions).where(eq(sessions.personId, e.personId));
		return true;
	});
	if (!ok) return { ok: false, ungueltig: true, fehler: 'Dieser Link gilt nicht (mehr).' };
	await audit({
		category: 'security',
		action: 'guest.setup',
		actorId: e.personId,
		entityType: 'person',
		entityId: e.personId,
		ip: input.ip
	});
	return { ok: true, personId: e.personId };
}

export type GastLoginErgebnis =
	{ ok: true; personId: string } | { ok: false; reason: 'invalid' | 'key_unreadable' };

/**
 * Anmeldung als Gast mit Mail, Passwort und Code. Nur Gastkonten, aktiv, Zugang nicht
 * abgelaufen und mit mindestens einer gültigen Rolle. Die Bremse zählt der Aufrufer vorher.
 */
export async function gastLogin(input: {
	mail: string;
	passwort: string;
	code: string;
}): Promise<GastLoginErgebnis> {
	const mail = gastMail(input.mail);
	const passwort = input.passwort.slice(0, PASSWORT_MAX);
	if (!mail) {
		await burnPasswordTime(passwort);
		return { ok: false, reason: 'invalid' };
	}
	const [row] = await db
		.select({
			cred: localCredentials,
			anmeldung: persons.authSource,
			status: persons.status,
			accessUntil: persons.accessUntil
		})
		.from(localCredentials)
		.innerJoin(persons, eq(persons.id, localCredentials.personId))
		.where(eq(localCredentials.loginName, mail));
	if (!row || row.anmeldung !== 'gast') {
		await burnPasswordTime(passwort);
		return { ok: false, reason: 'invalid' };
	}
	if (!(await verifyPassword(row.cred.passwordHash, passwort)))
		return { ok: false, reason: 'invalid' };
	let key: Uint8Array;
	try {
		key = decryptSecret(row.cred.totpKeyEnc);
	} catch {
		console.error('TOTP-Schlüssel eines Gastes nicht lesbar: ENCRYPTION_KEY prüfen.');
		return { ok: false, reason: 'key_unreadable' };
	}
	const step = verifyTotpStep(key, input.code, row.cred.totpLastStep);
	const aktiv =
		row.status === 'active' && !!row.accessUntil && row.accessUntil.getTime() > Date.now();
	if (step === null || !aktiv) return { ok: false, reason: 'invalid' };
	const [rolle] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(personAreaRoles)
		.where(
			and(
				eq(personAreaRoles.personId, row.cred.personId),
				sql`(${personAreaRoles.validUntil} is null or ${personAreaRoles.validUntil} > now())`
			)
		);
	if (!rolle?.n) return { ok: false, reason: 'invalid' };
	const updated = await db
		.update(localCredentials)
		.set({ totpLastStep: step })
		.where(
			sql`${localCredentials.personId} = ${row.cred.personId} and (${localCredentials.totpLastStep} is null or ${localCredentials.totpLastStep} < ${step})`
		)
		.returning({ id: localCredentials.personId });
	if (updated.length !== 1) return { ok: false, reason: 'invalid' };
	return { ok: true, personId: row.cred.personId };
}

/**
 * Worker, täglich: Sitzungen von Gästen mit beendetem Zugang löschen (sie gelten ohnehin nicht
 * mehr) und abgelaufene oder benutzte Einladungen nach 30 Tagen entfernen.
 */
export async function gaesteAufraeumen(): Promise<{ sitzungen: number; einladungen: number }> {
	const s = await db.execute<{ id: string }>(sql`
		delete from session s using person p
		where p.id = s.person_id and p.auth_source::text = 'gast' and p.access_until <= now()
		returning s.id`);
	const e = await db.execute<{ id: string }>(sql`
		delete from guest_invite
		where (used_at is not null or expires_at <= now()) and created_at < now() - interval '30 days'
		returning id`);
	return { sitzungen: s.length, einladungen: e.length };
}

/** Für die Übersicht: offene Einladung und Ende des Zugangs je Gast */
export async function gastStand(personId: string): Promise<{
	eingerichtet: boolean;
	einladungBis: Date | null;
	zugangBis: Date | null;
}> {
	const [p] = await db
		.select({ zugangBis: persons.accessUntil })
		.from(persons)
		.where(eq(persons.id, personId));
	const [c] = await db
		.select({ id: localCredentials.personId })
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	const [i] = await db
		.select({ bis: guestInvites.expiresAt })
		.from(guestInvites)
		.where(
			and(
				eq(guestInvites.personId, personId),
				isNull(guestInvites.usedAt),
				gt(guestInvites.expiresAt, sql`now()`)
			)
		);
	return { eingerichtet: !!c, einladungBis: i?.bis ?? null, zugangBis: p?.zugangBis ?? null };
}
