/**
 * Notfallzugang für System-Admins (Spec Kap. 4) einrichten, neu setzen oder sperren.
 * Läuft auf dem Server im Container der Anwendung:
 *
 *   docker compose exec app node scripts/notfall-admin.ts einrichten <kennung> <e-mail> [Anzeigename]
 *   docker compose exec app node scripts/notfall-admin.ts sperren <kennung>
 *
 * „einrichten“ erzeugt ein zufälliges Passwort und einen neuen TOTP-Schlüssel,
 * zeigt beide einmal an und beendet alle Sitzungen des Kontos. Beides gehört
 * sofort in den Passwortmanager bzw. die Authenticator-App, nie in Tickets oder Mails.
 */
import { eq } from 'drizzle-orm';
import { audit } from '../src/lib/server/audit.ts';
import { setupEmergencyAdmin } from '../src/lib/server/auth/local.ts';
import { closeDb, db } from '../src/lib/server/db/index.ts';
import { localCredentials, persons, sessions } from '../src/lib/server/db/schema.ts';

const [befehl, kennung, email, ...name] = process.argv.slice(2);

async function main(): Promise<number> {
	if (befehl === 'einrichten' && kennung && email) {
		if (!process.env.ENCRYPTION_KEY) {
			console.error('ENCRYPTION_KEY fehlt.');
			return 1;
		}
		const r = await setupEmergencyAdmin({
			loginName: kennung,
			email,
			displayName: name.join(' ')
		});
		await audit({
			category: 'security',
			action: 'emergency_access.setup',
			entityType: 'person',
			entityId: r.personId,
			details: { kennung: kennung.toLowerCase() }
		});
		console.log(`
Notfallzugang eingerichtet für „${kennung.toLowerCase()}“.

  Passwort:        ${r.password}
  TOTP-Schlüssel:  ${r.totpKey.replace(/(.{4})/g, '$1 ').trim()}
  oder als Link:   ${r.totpUri}

Beides jetzt im Passwortmanager bzw. in der Authenticator-App speichern.
Diese Angaben werden nicht noch einmal angezeigt. Alte Sitzungen sind beendet.
`);
		return 0;
	}
	if (befehl === 'sperren' && kennung) {
		const [cred] = await db
			.select({ personId: localCredentials.personId })
			.from(localCredentials)
			.where(eq(localCredentials.loginName, kennung.toLowerCase()));
		if (!cred) {
			console.error('Kennung nicht gefunden.');
			return 1;
		}
		await db
			.update(persons)
			.set({ status: 'disabled', disabledAt: new Date() })
			.where(eq(persons.id, cred.personId));
		await db.delete(sessions).where(eq(sessions.personId, cred.personId));
		await audit({
			category: 'security',
			action: 'emergency_access.disabled',
			entityType: 'person',
			entityId: cred.personId
		});
		console.log('Notfallzugang gesperrt, Sitzungen beendet. Wieder freigeben mit „einrichten“.');
		return 0;
	}
	console.error(
		'Aufruf:\n  node scripts/notfall-admin.ts einrichten <kennung> <e-mail> [Anzeigename]\n  node scripts/notfall-admin.ts sperren <kennung>'
	);
	return 2;
}

try {
	process.exitCode = await main();
} catch (err) {
	console.error(err instanceof Error ? err.message : err);
	process.exitCode = 1;
} finally {
	await closeDb();
}
