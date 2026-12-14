/**
 * Abschluss einer Microsoft-Anmeldung: Profil und Gruppen per Graph lesen,
 * Zugang prüfen, Person anlegen oder abgleichen, Rollen je Bereich neu setzen.
 */
import { eq, sql } from 'drizzle-orm';
import { isAreaRole } from '../../roles.ts';
import { db } from '../db/index.ts';
import { areaRoleMappings, personAreaRoles, persons } from '../db/schema.ts';
import { fetchGroupIds, fetchMe, getEntraConfig } from './entra.ts';
import { resolveEntraLogin, type GroupRoleMapping } from './entra-login.ts';

export type EntraFinish =
	| { ok: true; personId: string; created: boolean; systemAdmin: boolean; roleCount: number }
	| { ok: false; reason: string; cause?: string };

export async function loadMappings(): Promise<GroupRoleMapping[]> {
	const rows = await db.select().from(areaRoleMappings);
	return rows
		.filter((r) => isAreaRole(r.role))
		.map((r) => ({ groupId: r.groupId.toLowerCase(), areaId: r.areaId, role: r.role }));
}

export async function finishEntraLogin(oid: string, graphToken: string): Promise<EntraFinish> {
	const entra = getEntraConfig();
	if (!entra) return { ok: false, reason: 'not_configured' };

	let me: Awaited<ReturnType<typeof fetchMe>>;
	let groupIds: string[];
	try {
		[me, groupIds] = await Promise.all([fetchMe(graphToken), fetchGroupIds(graphToken)]);
	} catch (err) {
		console.error('Microsoft Graph nicht erreichbar:', err);
		return { ok: false, reason: 'failed', cause: 'graph' };
	}
	if (me.id !== oid) return { ok: false, reason: 'failed', cause: 'oid_mismatch' };

	const decision = resolveEntraLogin({
		email: me.mail ?? me.userPrincipalName ?? '',
		groupIds,
		accountEnabled: me.accountEnabled !== false,
		adminGroupId: entra.adminGroupId,
		mappings: await loadMappings()
	});
	if (!decision.ok) return { ok: false, reason: decision.reason };

	const displayName = (me.displayName?.trim() || decision.email).slice(0, 200);
	try {
		return await savePerson(oid, decision, displayName);
	} catch (err) {
		// Adresse gehört inzwischen einem anderen Konto (eindeutiger Index)
		if ((err as { cause?: { code?: string } }).cause?.code === '23505') {
			return { ok: false, reason: 'conflict' };
		}
		throw err;
	}
}

function savePerson(
	oid: string,
	decision: Extract<ReturnType<typeof resolveEntraLogin>, { ok: true }>,
	displayName: string
): Promise<EntraFinish> {
	return db.transaction(async (tx) => {
		const [byOid] = await tx.select().from(persons).where(eq(persons.entraOid, oid));
		let personId: string;
		let created = false;
		if (byOid) {
			if (byOid.status !== 'active') return { ok: false, reason: 'account_disabled' } as const;
			personId = byOid.id;
			await tx
				.update(persons)
				.set({ email: decision.email, displayName, systemAdmin: decision.systemAdmin })
				.where(eq(persons.id, personId));
		} else {
			// Gleiche Adresse, aber anderes Konto (z. B. Notfallzugang): nicht verknüpfen
			const [byEmail] = await tx
				.select({ id: persons.id })
				.from(persons)
				.where(sql`lower(${persons.email}) = lower(${decision.email})`);
			if (byEmail) return { ok: false, reason: 'conflict' } as const;
			const [row] = await tx
				.insert(persons)
				.values({
					entraOid: oid,
					email: decision.email,
					displayName,
					authSource: 'entra',
					systemAdmin: decision.systemAdmin
				})
				.returning({ id: persons.id });
			personId = row.id;
			created = true;
		}
		await tx.delete(personAreaRoles).where(eq(personAreaRoles.personId, personId));
		if (decision.roles.length > 0) {
			await tx.insert(personAreaRoles).values(decision.roles.map((r) => ({ personId, ...r })));
		}
		return {
			ok: true,
			personId,
			created,
			systemAdmin: decision.systemAdmin,
			roleCount: decision.roles.length
		} as const;
	});
}
