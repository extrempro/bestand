import type { Principal } from '#lib/server/auth/access.ts';
import type { AuthMethod, SessionPerson } from '#lib/server/auth/session.ts';

declare global {
	namespace App {
		interface Locals {
			person: SessionPerson | null;
			session: { id: string; authMethod: AuthMethod } | null;
			principal: Principal | null;
		}
		interface Error {
			message: string;
		}
	}
}

export {};
