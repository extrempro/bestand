/**
 * Lokaler Notfallzugang (Spec Kap. 4): nur für System-Admins, wenn die
 * Anmeldung mit Microsoft nicht geht. Eingerichtet wird er auf dem Server
 * (scripts/notfall-admin.ts), angemeldet wird mit Kennung, Passwort und
 * Code aus einer Authenticator-App (TOTP) in einem Schritt.
 *
 * Gegen Erraten: wachsende Wartezeit nach Fehlversuchen je Konto
 * (throttle.ts), gleiche Rechenzeit für unbekannte Kennungen, eine
 * gemeinsame Fehlermeldung für alle Fehler.
 */
import { randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { decryptSecret, encryptSecret } from '../crypto.ts';
import { db } from '../db/index.ts';
import { localCredentials, persons, sessions } from '../db/schema.ts';
import { burnPasswordTime, hashPassword, verifyPassword } from './password.ts';
import { remainingWaitMs } from './throttle.ts';
import { generateTotpKey, totpUri, verifyTotpStep } from './totp.ts';
import { encodeBase32NoPadding } from '@oslojs/encoding';

export const LOGIN_NAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

export type LocalLoginResult =
	| { ok: true; personId: string }
	| { ok: false; reason: 'invalid' }
	| { ok: false; reason: 'wait'; waitMs: number };

export async function localLogin(input: {
	loginName: string;
	password: string;
	code: string;
}): Promise<LocalLoginResult> {
	const loginName = input.loginName.trim().toLowerCase();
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
	const waitMs = remainingWaitMs(cred.failedAttempts, cred.lastFailedAt);
	if (waitMs > 0) return { ok: false, reason: 'wait', waitMs };

	const passwordOk = await verifyPassword(cred.passwordHash, password);
	let step: number | null = null;
	if (passwordOk) {
		try {
			step = verifyTotpStep(decryptSecret(cred.totpKeyEnc), input.code, cred.totpLastStep);
		} catch (err) {
			console.error('TOTP-Schlüssel nicht lesbar (ENCRYPTION_KEY geändert?):', err);
		}
	}
	if (!passwordOk || step === null || row.status !== 'active' || !row.admin) {
		await db
			.update(localCredentials)
			.set({
				failedAttempts: sql`${localCredentials.failedAttempts} + 1`,
				lastFailedAt: new Date()
			})
			.where(eq(localCredentials.personId, cred.personId));
		return { ok: false, reason: 'invalid' };
	}
	// Zeitschritt nur weiterzählen, wenn er größer ist (zwei Anfragen gleichzeitig)
	const updated = await db
		.update(localCredentials)
		.set({ failedAttempts: 0, lastFailedAt: null, totpLastStep: step })
		.where(
			sql`${localCredentials.personId} = ${cred.personId} and (${localCredentials.totpLastStep} is null or ${localCredentials.totpLastStep} < ${step})`
		)
		.returning({ id: localCredentials.personId });
	if (updated.length !== 1) return { ok: false, reason: 'invalid' };
	return { ok: true, personId: cred.personId };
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
					failedAttempts: 0,
					lastFailedAt: null,
					updatedAt: new Date()
				})
				.where(eq(localCredentials.personId, id));
			await tx
				.update(persons)
				.set({ status: 'active', systemAdmin: true })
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
