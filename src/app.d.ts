import type { Principal } from '#lib/server/auth/access.ts';
import type { AuthMethod, SessionPerson } from '#lib/server/auth/session.ts';

declare global {
	namespace App {
		interface Locals {
			person: SessionPerson | null;
			session: { id: string; authMethod: AuthMethod } | null;
			principal: Principal | null;
			/** Funktion, die die aufgerufene Seite braucht (Spec Kap. 6.10) */
			feature: import('#lib/bereich.ts').Feature | null;
		}
		interface Error {
			message: string;
			/** Fehlernummer für die IT (seit 0.57.0, nur bei unerwarteten Fehlern) */
			id?: string;
		}
	}
}

export {};
