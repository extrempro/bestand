/**
 * Empfänger von Änderungsscheinen (Spec Kap. 6.8, seit 0.70.0): je Bereich eine Liste aus
 * Personen mit Rolle im Bereich und Postfächern bzw. Verteilern. Die Bereichsverwaltung pflegt
 * sie; wer einen Schein anlegt, wählt nur daraus. Freie Adressen gibt es beim Anlegen nicht.
 * Mails enthalten nur einen Link, deshalb brauchen Empfänger mindestens „Nur lesen“.
 */
import { and, asc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { audit } from './audit.ts';
import { db, scoped, type ScopedTx } from './db/index.ts';
import {
	personAreaRoles,
	persons,
	repairOrderRecipients,
	repairOrders,
	repairRecipients
} from './db/schema.ts';
import { isUuid, type Who } from './lager.ts';
import { allowedAddress, describeMailConfig } from './mail.ts';

/** Höchstens so viele Einträge je Bereich */
export const MAX_RECIPIENTS = 30;
/** Höchstens so viele Empfänger je Änderungsschein */
export const MAX_CHOSEN = 10;
export const MAX_LABEL = 60;

export interface Recipient {
	id: string;
	kind: 'person' | 'postfach';
	/** Name der Person bzw. Bezeichnung */
	name: string;
	address: string;
	preselected: boolean;
	/** false: Person hat im Bereich keine Rolle mehr (oder nur Gast), Postfach ohne erlaubte Adresse */
	usable: boolean;
	/** false: keine Mail möglich (nicht eingerichtet, fremde Domain); Personen bekommen den Hinweis in der App */
	mail: boolean;
	personId: string | null;
}

/** Aktive Personen mit gültiger Rolle im Bereich, ohne Gäste */
async function membersOf(areaId: string, ids?: string[]) {
	if (ids && !ids.length) return [];
	return db
		.selectDistinct({ id: persons.id, name: persons.displayName, email: persons.email })
		.from(persons)
		.innerJoin(personAreaRoles, eq(personAreaRoles.personId, persons.id))
		.where(
			and(
				eq(persons.status, 'active'),
				eq(personAreaRoles.areaId, areaId),
				ne(personAreaRoles.role, 'gast'),
				or(isNull(personAreaRoles.validUntil), gt(personAreaRoles.validUntil, sql`now()`)),
				ids ? inArray(persons.id, ids) : undefined
			)
		)
		.orderBy(asc(persons.displayName));
}

/** Liste der Empfänger eines Bereichs (RLS: jede Rolle außer Gast). */
export async function listRecipients(personId: string, areaId: string): Promise<Recipient[]> {
	const rows = await scoped(personId, (tx) =>
		tx.select().from(repairRecipients).where(eq(repairRecipients.areaId, areaId))
	);
	const ids = rows.flatMap((r) => (r.personId ? [r.personId] : []));
	const members = new Map((await membersOf(areaId, ids)).map((m) => [m.id, m]));
	const domains = describeMailConfig().cfg?.domains ?? [];
	return rows
		.map((r): Recipient => {
			const m = r.personId ? members.get(r.personId) : undefined;
			const address = r.personId ? (m?.email ?? '') : r.address!;
			const mail = !!allowedAddress(address, domains);
			return {
				id: r.id,
				kind: r.personId ? 'person' : 'postfach',
				name: r.personId ? (m?.name ?? 'Person ohne Rolle im Bereich') : r.label!,
				address,
				preselected: r.preselected,
				usable: r.personId ? !!m : mail,
				mail,
				personId: r.personId
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Personen, die noch nicht in der Liste stehen (nur für die Bereichsverwaltung). */
export async function addablePersons(areaId: string, list: Recipient[]) {
	const taken = new Set(list.map((r) => r.personId));
	return (await membersOf(areaId))
		.filter((m) => !taken.has(m.id))
		.map((m) => ({ id: m.id, name: m.name }));
}

type Saved = { ok: true } | { ok: false; message: string };
const errorCode = (e: unknown) =>
	(e as { cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code;

/** Eintrag anlegen: entweder eine Person mit Rolle oder Bezeichnung und Adresse. */
export async function addRecipient(
	who: Who,
	areaId: string,
	input: { personId?: string; label?: string; address?: string; preselected: boolean }
): Promise<Saved> {
	let values: { personId: string } | { label: string; address: string };
	if (input.personId !== undefined) {
		if (!isUuid(input.personId) || !(await membersOf(areaId, [input.personId])).length)
			return { ok: false, message: 'Bitte eine Person mit Rolle im Bereich wählen.' };
		values = { personId: input.personId };
	} else {
		const label = Array.from(
			(input.label ?? '')
				.normalize('NFKC')
				.replace(/[\p{Cc}\p{Cf}]/gu, ' ')
				.replace(/\s+/g, ' ')
				.trim()
		);
		if (!label.length || label.length > MAX_LABEL)
			return { ok: false, message: `Bitte eine Bezeichnung mit 1 bis ${MAX_LABEL} Zeichen.` };
		const cfg = describeMailConfig().cfg;
		if (!cfg) return { ok: false, message: 'Mail ist nicht eingerichtet (siehe Inbetriebnahme).' };
		const address = allowedAddress(input.address, cfg.domains);
		if (!address)
			return {
				ok: false,
				message: 'Bitte eine Adresse einer erlaubten Domain (MAIL_ALLOWED_DOMAINS).'
			};
		values = { label: label.join(''), address };
	}
	try {
		const row = await scoped(who.personId, async (tx) => {
			// zwei gleichzeitige Einträge überschreiten die Höchstzahl nicht
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtextextended('recipient:' || ${areaId}, 17))`
			);
			const [{ n }] = await tx
				.select({ n: sql<number>`count(*)::int` })
				.from(repairRecipients)
				.where(eq(repairRecipients.areaId, areaId));
			if (n >= MAX_RECIPIENTS) return null;
			const [r] = await tx
				.insert(repairRecipients)
				.values({ areaId, preselected: input.preselected, ...values })
				.returning({ id: repairRecipients.id });
			return r;
		});
		if (!row) return { ok: false, message: `Höchstens ${MAX_RECIPIENTS} Empfänger je Bereich.` };
		await log(who, areaId, 'repair.recipient_added', row.id, {
			kind: 'personId' in values ? 'person' : 'postfach',
			...('address' in values ? { domain: values.address.split('@')[1] } : {}),
			preselected: input.preselected
		});
		return { ok: true };
	} catch (e) {
		if (errorCode(e) === '23505') return { ok: false, message: 'Steht schon in der Liste.' };
		if (errorCode(e) === '42501') return { ok: false, message: 'Kein Recht.' };
		throw e;
	}
}

/** Vorauswahl beim Anlegen ein- oder ausschalten. */
export async function preselectRecipient(who: Who, areaId: string, id: string, on: boolean) {
	if (!isUuid(id)) return false;
	const r = await scoped(who.personId, (tx) =>
		tx
			.update(repairRecipients)
			.set({ preselected: on })
			.where(and(eq(repairRecipients.id, id), eq(repairRecipients.areaId, areaId)))
			.returning({ id: repairRecipients.id })
	);
	if (r.length) await log(who, areaId, 'repair.recipient_changed', id, { preselected: on });
	return r.length > 0;
}

/** Aus der Liste nehmen; vorhandene Scheine zeigen ihn dann nicht mehr. */
export async function removeRecipient(who: Who, areaId: string, id: string) {
	if (!isUuid(id)) return false;
	const r = await scoped(who.personId, (tx) =>
		tx
			.delete(repairRecipients)
			.where(and(eq(repairRecipients.id, id), eq(repairRecipients.areaId, areaId)))
			.returning({ address: repairRecipients.address })
	);
	if (r.length)
		await log(
			who,
			areaId,
			'repair.recipient_removed',
			id,
			r[0].address ? { kind: 'postfach', domain: r[0].address.split('@')[1] } : { kind: 'person' }
		);
	return r.length > 0;
}

function log(
	who: Who,
	areaId: string,
	action: string,
	entityId: string,
	details: Record<string, unknown>
) {
	return audit({
		category: 'admin',
		action,
		actorId: who.personId,
		areaId,
		entityType: 'recipient',
		entityId,
		details,
		ip: who.ip
	});
}

/** Gewählte Empfänger prüfen; null, wenn einer nicht (mehr) wählbar ist. Ohne Angabe die Vorauswahl. */
export async function chooseRecipients(
	personId: string,
	areaId: string,
	raw: string[] | undefined
): Promise<Recipient[] | null> {
	const list = (await listRecipients(personId, areaId)).filter((r) => r.usable);
	if (!raw) return list.filter((r) => r.preselected).slice(0, MAX_CHOSEN);
	const ids = new Set(raw.map((v) => v.toLowerCase()));
	const chosen = list.filter((r) => ids.has(r.id));
	return chosen.length === ids.size && ids.size <= MAX_CHOSEN ? chosen : null;
}

/** Auswahl am Schein speichern (in der Transaktion des Anlegens). */
export async function saveChosen(
	tx: ScopedTx,
	areaId: string,
	repairId: string,
	chosen: Recipient[]
) {
	if (chosen.length)
		await tx
			.insert(repairOrderRecipients)
			.values(chosen.map((r) => ({ repairId, recipientId: r.id, areaId })));
}

/** Namen der Empfänger eines Scheins für die Anzeige. */
export async function recipientNames(personId: string, areaId: string, repairId: string) {
	const ids = await scoped(personId, (tx) =>
		tx
			.select({ id: repairOrderRecipients.recipientId })
			.from(repairOrderRecipients)
			.innerJoin(repairOrders, eq(repairOrders.id, repairOrderRecipients.repairId))
			.where(and(eq(repairOrders.id, repairId), eq(repairOrders.areaId, areaId)))
	);
	if (!ids.length) return [];
	const set = new Set(ids.map((r) => r.id));
	return (await listRecipients(personId, areaId)).filter((r) => set.has(r.id)).map((r) => r.name);
}
