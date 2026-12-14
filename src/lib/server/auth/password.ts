import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id (Standard von @node-rs/argon2) mit den OWASP-Werten:
 * 19 MiB Speicher, 2 Durchläufe, 1 Thread.
 */
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 };

export function hashPassword(password: string): Promise<string> {
	return hash(password.normalize('NFC'), OPTIONS);
}

export async function verifyPassword(hashValue: string, password: string): Promise<boolean> {
	try {
		return await verify(hashValue, password.normalize('NFC'));
	} catch {
		return false;
	}
}

/** Für unbekannte Konten dieselbe Rechenzeit verbrauchen (kein Erraten über Laufzeit). */
let dummyHash: Promise<string> | null = null;
export async function burnPasswordTime(password: string): Promise<void> {
	dummyHash ??= hashPassword('nicht-vorhandenes-konto-platzhalter');
	await verifyPassword(await dummyHash, password);
}
