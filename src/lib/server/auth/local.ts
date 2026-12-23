/**
 * Lokaler Notfallzugang (Spec Kap. 4): nur für System-Admins, wenn die
 * Anmeldung mit Microsoft nicht geht. Eingerichtet wird er auf dem Server
 * (scripts/notfall-admin.ts), angemeldet wird mit Kennung, Passwort und
 * Code aus einer Authenticator-App (TOTP) in einem Schritt.
 *
 * Gegen Erraten: begrenzte Versuche je Absender und je Kennung (rate-limit.ts,
 * vor der Prüfung gezählt), gleiche Rechenzeit für unbekannte Kennungen, eine
 * gemeinsame Fehlermeldung für alle Fehler.
 */
import { randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { decryptSecret, encryptSecret } from '../crypto.ts';
import { db } from '../db/index.ts';
import { localCredentials, persons, sessions } from '../db/schema.ts';
import { burnPasswordTime, hashPassword, verifyPassword } from './password.ts';
import { generateTotpKey, totpUri, verifyTotpStep } from './totp.ts';
import { encodeBase32NoPadding } from '@oslojs/encoding';

export const LOGIN_NAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

export type LocalLoginResult =
	| { ok: true; personId: string }
	| { ok: false; reason: 'invalid' }
	| { ok: false; reason: 'key_unreadable' };

/**
 * Kennung für das Protokoll: nur, wenn es dazu einen Notfallzugang gibt, sonst null – damit
 * versehentlich ins Feld getippte Passwörter oder fremde Eingaben nicht im Protokoll landen.
 * Dieselbe Abfrage für jede Eingabe, damit die Antwortzeit nichts verrät.
 */
export async function kennungFuerProtokoll(loginName: string): Promise<string | null> {
	const name = normalizeLoginName(loginName);
	const [row] = await db
		.select({ loginName: localCredentials.loginName })
		.from(localCredentials)
		.innerJoin(persons, eq(persons.id, localCredentials.personId))
		.where(
			sql`${localCredentials.loginName} = ${LOGIN_NAME.test(name) ? name : ''} and ${persons.authSource}::text = 'local'`
		);
	return row?.loginName ?? null;
}

/**
 * Prüft Kennung, Passwort und Code. Die Begrenzung der Versuche erledigt der
 * Aufrufer vorher (rate-limit.ts), unabhängig davon, ob es die Kennung gibt.
 */
export async function localLogin(input: {
	loginName: string;
	password: string;
	code: string;
}): Promise<LocalLoginResult> {
	const loginName = normalizeLoginName(input.loginName);
	const password = input.password.slice(0, 200);
	if (!LOGIN_NAME.test(loginName)) {
		await burnPasswordTime(password);
		return { ok: false, reason: 'invalid' };
	}
	const [row] = await db
		.select({ cred: localCredentials, status: persons.status, admin: persons.systemAdmin })
		.from(localCredentials)
		.innerJoin(persons, eq(persons.id, localCredentials.personId))
		.where(eq(localCredentials.loginName, loginName));
	if (!row) {
		await burnPasswordTime(password);
		return { ok: false, reason: 'invalid' };
	}
	const { cred } = row;
	if (!(await verifyPassword(cred.passwordHash, password))) return { ok: false, reason: 'invalid' };
	let key: Uint8Array;
	try {
		key = decryptSecret(cred.totpKeyEnc);
	} catch {
		console.error('TOTP-Schlüssel nicht lesbar: ENCRYPTION_KEY passt nicht zum Notfallzugang.');
		return { ok: false, reason: 'key_unreadable' };
	}
	const step = verifyTotpStep(key, input.code, cred.totpLastStep);
	if (step === null || row.status !== 'active' || !row.admin) {
		return { ok: false, reason: 'invalid' };
	}
	// Zeitschritt nur weiterzählen, wenn er größer ist: derselbe Code gilt auch
	// bei zwei gleichzeitigen Anfragen nur einmal
	const updated = await db
		.update(localCredentials)
		.set({ totpLastStep: step })
		.where(
			sql`${localCredentials.personId} = ${cred.personId} and (${localCredentials.totpLastStep} is null or ${localCredentials.totpLastStep} < ${step})`
		)
		.returning({ id: localCredentials.personId });
	if (updated.length !== 1) return { ok: false, reason: 'invalid' };
	return { ok: true, personId: cred.personId };
}

export function normalizeLoginName(value: string): string {
	return value.trim().toLowerCase().slice(0, 60);
}

/**
 * Beim Start prüfen, ob ENCRYPTION_KEY zu den gespeicherten TOTP-Schlüsseln
 * passt. Sonst schlägt jede Notfall-Anmeldung fehl – das soll im Log stehen,
 * bevor es gebraucht wird.
 */
export async function checkEmergencyKeys(): Promise<boolean> {
	const rows = await db.select({ enc: localCredentials.totpKeyEnc }).from(localCredentials);
	for (const r of rows) {
		try {
			decryptSecret(r.enc);
		} catch {
			console.error(
				'ENCRYPTION_KEY passt nicht zum Notfallzugang. Schlüssel prüfen oder Zugang neu einrichten (scripts/notfall-admin.ts).'
			);
			return false;
		}
	}
	return true;
}

/** Zufälliges Passwort für den Notfallzugang (24 Zeichen, ≈ 140 Bit). */
export function generatePassword(): string {
	return randomBytes(18).toString('base64url');
}

/**
 * Legt den Notfallzugang an oder setzt ihn neu (neues Passwort, neuer
 * TOTP-Schlüssel, alle Sitzungen beendet). Gibt die Zugangsdaten einmalig zurück.
 */
export async function setupEmergencyAdmin(input: {
	loginName: string;
	displayName: string;
	email: string;
}): Promise<{ personId: string; password: string; totpUri: string; totpKey: string }> {
	const loginName = input.loginName.trim().toLowerCase();
	if (!LOGIN_NAME.test(loginName)) throw new Error('Kennung: 3–40 Zeichen a–z, 0–9, . _ -');
	const email = input.email.trim();
	if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('E-Mail-Adresse ungültig');
	const password = generatePassword();
	const key = generateTotpKey();
	const passwordHash = await hashPassword(password);
	const totpKeyEnc = encryptSecret(key);

	const personId = await db.transaction(async (tx) => {
		const [existing] = await tx
			.select({ personId: localCredentials.personId })
			.from(localCredentials)
			.where(eq(localCredentials.loginName, loginName));
		let id = existing?.personId;
		if (!id) {
			const [taken] = await tx
				.select({ id: persons.id })
				.from(persons)
				.where(sql`lower(${persons.email}) = lower(${email})`);
			if (taken) throw new Error('Für diese E-Mail-Adresse gibt es schon ein Konto');
			const [row] = await tx
				.insert(persons)
				.values({
					email,
					displayName: input.displayName.trim() || loginName,
					authSource: 'local',
					systemAdmin: true
				})
				.returning({ id: persons.id });
			id = row.id;
			await tx
				.insert(localCredentials)
				.values({ personId: id, loginName, passwordHash, totpKeyEnc });
		} else {
			await tx
				.update(localCredentials)
				.set({
					passwordHash,
					totpKeyEnc,
					totpLastStep: null,
					updatedAt: new Date()
				})
				.where(eq(localCredentials.personId, id));
			await tx
				.update(persons)
				.set({ status: 'active', disabledAt: null, systemAdmin: true })
				.where(eq(persons.id, id));
			await tx.delete(sessions).where(eq(sessions.personId, id));
		}
		return id;
	});
	return {
		personId,
		password,
		totpUri: totpUri(key, loginName),
		totpKey: encodeBase32NoPadding(key)
	};
}
