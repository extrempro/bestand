/**
 * Personen und Rollen in der App (seit 0.60.0, Spec „Rollen in der App“).
 *
 * Rollen kommen aus zwei Quellen: Entra-Gruppen (bei jeder Anmeldung neu, laufen aus) und
 * in der App vergeben (group_id = APP_GRANT, bleiben bis Entziehen oder Ablauf). Vergeben
 * dürfen System-Admins überall und die Bereichsverwaltung im eigenen Bereich; die Prüfung
 * dafür steht in den Routen (darfRollenVergeben). Alles über die Besitzer-Verbindung, die
 * App-Rolle liest person_area_role nicht.
 *
 * Keine letzte Anmeldung, keine Aktivität: Die Seiten zeigen nur Rechte.
 */
import { and, asc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { AREA_ROLES, isAreaRole, ROLE_LABELS, type AreaRole } from '../roles.ts';
import { audit } from './audit.ts';
import { sucheImVerzeichnis, verzeichnisSuchtext } from './auth/entra.ts';
import { endAllSessions } from './auth/session.ts';
import { notify } from './benachrichtigungen.ts';
import { db } from './db/index.ts';
import { APP_GRANT, areas, auditLog, personAreaRoles, persons } from './db/schema.ts';
import { AttemptLimiter } from './rate-limit.ts';
import type { Principal } from './auth/access.ts';

export type Who = { personId: string; ip: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const uuidOk = (v: string) => UUID.test(v);

/**
 * Platzhalter für gelöschte Konten (konten.ts, seit 0.67.0): eine Zeile für alle, damit sich
 * Einträge nicht mehr zuordnen lassen. Gesperrt, ohne Anmeldung, erscheint in keiner Liste.
 */
export const GELOESCHT_ID = '00000000-0000-0000-0000-000000000001';

/** Gültig: ohne Ablauf oder Ablauf in der Zukunft */
const gueltig = or(isNull(personAreaRoles.validUntil), gt(personAreaRoles.validUntil, sql`now()`));

/** Darf die Person im Bereich Rollen vergeben? System-Admins überall, sonst Bereichsverwaltung. */
export function darfRollenVergeben(p: Principal, areaId: string): boolean {
	return p.systemAdmin || !!p.roles.get(areaId)?.has('verwaltung');
}

export interface RolleZeile {
	areaId: string;
	areaName: string;
	areaSlug: string;
	role: AreaRole;
	/** 'app' oder Gruppen-ID */
	quelle: string;
	grantedByName: string | null;
	grantedAt: Date | null;
	validUntil: Date | null;
}

export interface PersonZeile {
	id: string;
	name: string;
	mail: string;
	anmeldung: 'entra' | 'local' | 'gast';
	status: 'active' | 'disabled';
	systemAdmin: boolean;
	/** noch nie angemeldet (hinzugefügt, aber nicht da gewesen) */
	vorgemerkt: boolean;
	rollen: RolleZeile[];
}

async function rollenVon(personIds: string[], areaId?: string): Promise<Map<string, RolleZeile[]>> {
	const map = new Map<string, RolleZeile[]>();
	if (!personIds.length) return map;
	const geber = db.select({ id: persons.id, name: persons.displayName }).from(persons).as('geber');
	const rows = await db
		.select({
			personId: personAreaRoles.personId,
			areaId: personAreaRoles.areaId,
			areaName: areas.name,
			areaSlug: areas.slug,
			role: personAreaRoles.role,
			quelle: personAreaRoles.groupId,
			grantedByName: geber.name,
			grantedAt: personAreaRoles.grantedAt,
			validUntil: personAreaRoles.validUntil
		})
		.from(personAreaRoles)
		.innerJoin(areas, eq(areas.id, personAreaRoles.areaId))
		.leftJoin(geber, eq(geber.id, personAreaRoles.grantedBy))
		.where(
			and(
				inArray(personAreaRoles.personId, personIds),
				gueltig,
				areaId ? eq(personAreaRoles.areaId, areaId) : undefined
			)
		)
		.orderBy(asc(areas.name), asc(personAreaRoles.role));
	for (const r of rows) {
		if (!isAreaRole(r.role)) continue;
		const l = map.get(r.personId) ?? [];
		l.push({ ...r, role: r.role });
		map.set(r.personId, l);
	}
	return map;
}

export const PERSONEN_FILTER = ['alle', 'ohne', 'gaeste', 'ablauf', 'gruppen', 'admins'] as const;
export type PersonenFilter = (typeof PERSONEN_FILTER)[number];
export const LISTE = 50;

/** Personen für „Verwaltung › Personen“ (nur System-Admins) oder einen Bereich. */
export async function listPersonen(opts: {
	q?: string;
	areaId?: string | null;
	role?: AreaRole | null;
	filter?: PersonenFilter;
	limit?: number;
	/** nur Personen mit Rolle in diesem Bereich (Ansicht der Bereichsverwaltung) */
	nurBereich?: string;
}): Promise<{ personen: PersonZeile[]; gesamt: number; zahlen: Record<PersonenFilter, number> }> {
	const q = (opts.q ?? '').normalize('NFKC').trim().slice(0, 60).toLowerCase();
	const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
	const imBereich = opts.nurBereich ?? opts.areaId ?? null;
	const rolle = (extra: ReturnType<typeof sql> | undefined) =>
		sql`exists (select 1 from ${personAreaRoles} r where r.person_id = ${persons.id}
			and (r.valid_until is null or r.valid_until > now())
			${imBereich ? sql`and r.area_id = ${imBereich}` : sql``}
			${opts.role ? sql`and r.role = ${opts.role}` : sql``}
			${extra ?? sql``})`;
	const keineRolle = sql`not exists (select 1 from ${personAreaRoles} r where r.person_id = ${persons.id}
		and (r.valid_until is null or r.valid_until > now()))`;
	const bedingung = (f: PersonenFilter) => {
		switch (f) {
			case 'ohne':
				return imBereich ? sql`false` : and(keineRolle, eq(persons.systemAdmin, false));
			case 'gaeste':
				return eq(persons.authSource, 'gast');
			case 'ablauf':
				return rolle(
					sql`and r.valid_until is not null and r.valid_until < now() + interval '30 days'`
				);
			case 'gruppen':
				return rolle(sql`and r.group_id <> ${APP_GRANT}`);
			case 'admins':
				return eq(persons.systemAdmin, true);
			default:
				return undefined;
		}
	};
	const basis = and(
		ne(persons.id, GELOESCHT_ID),
		like
			? sql`(lower(${persons.displayName}) like ${like} or lower(${persons.email}) like ${like})`
			: undefined,
		imBereich || opts.role ? rolle(undefined) : undefined
	);
	const zahlenRows = await db
		.select(
			Object.fromEntries(
				PERSONEN_FILTER.map((f) => [
					f,
					sql<number>`count(*) filter (where ${bedingung(f) ?? sql`true`})::int`
				])
			) as Record<PersonenFilter, ReturnType<typeof sql<number>>>
		)
		.from(persons)
		.where(basis);
	const zahlen = zahlenRows[0] as unknown as Record<PersonenFilter, number>;
	const f = opts.filter ?? 'alle';
	const limit = Math.min(Math.max(opts.limit ?? LISTE, 1), 1000);
	const rows = await db
		.select({
			id: persons.id,
			name: persons.displayName,
			mail: persons.email,
			anmeldung: persons.authSource,
			status: persons.status,
			systemAdmin: persons.systemAdmin,
			lastLoginAt: persons.lastLoginAt
		})
		.from(persons)
		.where(and(basis, bedingung(f)))
		.orderBy(asc(sql`lower(${persons.displayName})`), asc(persons.id))
		.limit(limit);
	const rollen = await rollenVon(
		rows.map((r) => r.id),
		opts.nurBereich
	);
	return {
		personen: rows.map((r) => ({
			id: r.id,
			name: r.name,
			mail: r.mail,
			anmeldung: r.anmeldung,
			status: r.status,
			systemAdmin: r.systemAdmin,
			vorgemerkt: r.lastLoginAt === null,
			rollen: rollen.get(r.id) ?? []
		})),
		gesamt: zahlen[f],
		zahlen
	};
}

export async function personDetail(id: string) {
	if (!uuidOk(id) || id === GELOESCHT_ID) return null;
	const { personen } = await listPersonenNachId([id]);
	const p = personen[0];
	if (!p) return null;
	const verlauf = await db
		.select({
			id: auditLog.id,
			action: auditLog.action,
			details: auditLog.details,
			at: auditLog.at,
			actorName: persons.displayName,
			areaName: areas.name
		})
		.from(auditLog)
		.leftJoin(persons, eq(persons.id, auditLog.actorId))
		.leftJoin(areas, eq(areas.id, auditLog.areaId))
		.where(
			and(
				eq(auditLog.entityType, 'person'),
				eq(auditLog.entityId, id),
				inArray(auditLog.action, [
					'person.added',
					'role.granted',
					'role.revoked',
					'role.expired',
					'person.disabled',
					'person.enabled',
					'sessions.ended'
				])
			)
		)
		.orderBy(sql`${auditLog.id} desc`)
		.limit(20);
	return { ...p, verlauf };
}

async function listPersonenNachId(ids: string[]) {
	const rows = await db
		.select({
			id: persons.id,
			name: persons.displayName,
			mail: persons.email,
			anmeldung: persons.authSource,
			status: persons.status,
			systemAdmin: persons.systemAdmin,
			lastLoginAt: persons.lastLoginAt
		})
		.from(persons)
		.where(inArray(persons.id, ids));
	const rollen = await rollenVon(ids);
	return {
		personen: rows.map((r) => ({
			id: r.id,
			name: r.name,
			mail: r.mail,
			anmeldung: r.anmeldung,
			status: r.status,
			systemAdmin: r.systemAdmin,
			vorgemerkt: r.lastLoginAt === null,
			rollen: rollen.get(r.id) ?? []
		}))
	};
}

/** Suche: höchstens 30 je Minute und Person (die Verzeichnissuche kostet Graph-Aufrufe) */
const suchBremse = new AttemptLimiter({ limit: 30, windowMs: 60_000 });

export interface Treffer {
	/** bekannte Person in der App */
	personId: string | null;
	/** Entra-Objekt-ID (für neue Personen aus dem Verzeichnis) */
	oid: string | null;
	name: string;
	mail: string;
	/** hat schon eine Rolle in diesem Bereich */
	schonImBereich: boolean;
}

/**
 * Suche zum Hinzufügen: bekannte Personen der App und, wenn Entra eingerichtet ist, das
 * Verzeichnis. Ab 3 Zeichen, höchstens 10 Treffer, nur Name und Mail. Die Suche selbst
 * kommt nicht ins Protokoll (sonst entsteht ein Suchverlauf je Person).
 */
export async function suchePersonen(
	who: Who,
	q: string,
	areaId: string | null
): Promise<{ treffer: Treffer[]; fehler?: string }> {
	const text = verzeichnisSuchtext(q);
	if (!text) return { treffer: [] };
	if (suchBremse.acquire(who.personId) > 0)
		return { treffer: [], fehler: 'Zu viele Suchen in kurzer Zeit. Bitte kurz warten.' };
	const like = `%${text.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	const bekannt = await db
		.select({
			id: persons.id,
			oid: persons.entraOid,
			name: persons.displayName,
			mail: persons.email,
			schon: areaId
				? sql<boolean>`exists (select 1 from ${personAreaRoles} r where r.person_id = ${persons.id} and r.area_id = ${areaId} and (r.valid_until is null or r.valid_until > now()))`
				: sql<boolean>`false`
		})
		.from(persons)
		.where(
			and(
				eq(persons.status, 'active'),
				eq(persons.authSource, 'entra'),
				sql`(lower(${persons.displayName}) like ${like} or lower(${persons.email}) like ${like})`
			)
		)
		.orderBy(asc(persons.displayName))
		.limit(10);
	const treffer: Treffer[] = bekannt.map((b) => ({
		personId: b.id,
		oid: b.oid,
		name: b.name,
		mail: b.mail,
		schonImBereich: b.schon
	}));
	let fehler: string | undefined;
	try {
		const verzeichnis = await sucheImVerzeichnis(text);
		const oids = new Set(treffer.map((t) => t.oid).filter(Boolean));
		const mails = new Set(treffer.map((t) => t.mail.toLowerCase()));
		for (const v of verzeichnis) {
			if (oids.has(v.oid) || mails.has(v.mail.toLowerCase())) continue;
			treffer.push({
				personId: null,
				oid: v.oid,
				name: v.name,
				mail: v.mail,
				schonImBereich: false
			});
		}
	} catch (err) {
		console.error('Verzeichnissuche fehlgeschlagen:', err instanceof Error ? err.name : '');
		fehler =
			'Die Suche in Microsoft ist gerade nicht erreichbar; angezeigt werden nur bekannte Personen.';
	}
	return { treffer: treffer.slice(0, 10), fehler };
}

export type Ergebnis = { ok: true; personId: string } | { ok: false; fehler: string };

/** Ablaufdatum aus „JJJJ-MM-TT“ (Ende des Tages in Berlin); leer = ohne Ablauf */
export function ablaufAus(v: string): Date | null | 'ungueltig' {
	const t = v.trim();
	if (!t) return null;
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
	if (!m) return 'ungueltig';
	const tag = new Date(`${t}T00:00:00Z`);
	if (Number.isNaN(tag.getTime()) || tag.toISOString().slice(0, 10) !== t) return 'ungueltig';
	// Ende des Tages in Europe/Berlin (23:59:59 Ortszeit, Sommer- und Winterzeit)
	const name =
		new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', timeZoneName: 'longOffset' })
			.formatToParts(new Date(`${t}T12:00:00Z`))
			.find((x) => x.type === 'timeZoneName')?.value ?? 'GMT+01:00';
	const versatz = /GMT([+-]\d{2}:\d{2})/.exec(name)?.[1] ?? '+01:00';
	const ende = new Date(`${t}T23:59:59${versatz}`);
	if (ende.getTime() <= Date.now()) return 'ungueltig';
	if (ende.getTime() > Date.now() + 5 * 366 * 86_400_000) return 'ungueltig';
	return ende;
}

/**
 * Rolle vergeben (in der App). Neue Personen aus dem Verzeichnis werden mit Entra-ID
 * angelegt („vorgemerkt“, bis sie sich zum ersten Mal anmelden). Ist die Rolle schon in der
 * App vergeben, gilt das neue Ablaufdatum.
 */
export async function rolleGeben(
	who: Who,
	input: {
		areaId: string;
		role: string;
		personId?: string;
		neu?: { oid: string; name: string; mail: string };
		bis: string;
	}
): Promise<Ergebnis> {
	if (!isAreaRole(input.role)) return { ok: false, fehler: 'Bitte eine Rolle wählen.' };
	if (input.role === 'gast')
		return { ok: false, fehler: 'Gäste lädst du unter „Gast einladen“ ein.' };
	const role = input.role;
	const bis = ablaufAus(input.bis);
	if (bis === 'ungueltig')
		return { ok: false, fehler: 'Bitte ein Datum in der Zukunft (höchstens 5 Jahre) oder leer.' };
	const [area] = await db
		.select({ id: areas.id, name: areas.name, slug: areas.slug })
		.from(areas)
		.where(eq(areas.id, input.areaId));
	if (!area) return { ok: false, fehler: 'Diesen Bereich gibt es nicht.' };

	let personId = input.personId && uuidOk(input.personId) ? input.personId : null;
	let neuAngelegt = false;
	if (!personId && input.neu) {
		const r = await personAusVerzeichnis(input.neu);
		if (!r.ok) return r;
		personId = r.personId;
		neuAngelegt = r.neu;
	}
	if (!personId) return { ok: false, fehler: 'Bitte eine Person auswählen.' };
	const [p] = await db
		.select({ id: persons.id, status: persons.status, anmeldung: persons.authSource })
		.from(persons)
		.where(eq(persons.id, personId));
	if (!p) return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	if (p.status !== 'active') return { ok: false, fehler: 'Die Person ist gesperrt.' };
	if (p.anmeldung === 'gast')
		return { ok: false, fehler: 'Gäste haben nur die Rolle „Gast“ (über „Gast einladen“).' };

	if (!(await istSystemAdmin(who.personId))) {
		// Die Bereichsverwaltung ändert keine eigenen Rollen (sonst hebt sie eine Befristung auf)
		if (personId === who.personId)
			return { ok: false, fehler: 'Eigene Rollen ändert ein System-Admin.' };
		// Wie in der Suche: nur Konten mit Microsoft-Anmeldung
		if (p.anmeldung !== 'entra')
			return { ok: false, fehler: 'Bitte eine Person aus der Suche wählen.' };
		// Befristete Bereichsverwaltung vergibt sie höchstens bis zum eigenen Ablauf
		if (role === 'verwaltung') {
			const eigen = await eigeneVerwaltungBis(who.personId, area.id);
			if (eigen && (!bis || bis.getTime() > eigen.getTime()))
				return {
					ok: false,
					fehler: `Deine Bereichsverwaltung gilt bis ${datumKurz(eigen)}. Länger kannst du sie nicht vergeben.`
				};
		}
	}

	const [vorher] = await db
		.select({ bis: personAreaRoles.validUntil })
		.from(personAreaRoles)
		.where(
			and(
				eq(personAreaRoles.personId, personId),
				eq(personAreaRoles.areaId, area.id),
				eq(personAreaRoles.role, role),
				eq(personAreaRoles.groupId, APP_GRANT)
			)
		);

	try {
		await db
			.insert(personAreaRoles)
			.values({
				personId,
				areaId: area.id,
				role,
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
	} catch (e) {
		// Konto gerade gelöscht (Fremdschlüssel)
		if ((e as { cause?: { code?: string } }).cause?.code === '23503')
			return { ok: false, fehler: 'Diese Person gibt es nicht mehr.' };
		throw e;
	}
	if (neuAngelegt)
		await audit({
			category: 'security',
			action: 'person.added',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'person',
			entityId: personId,
			details: { quelle: 'verzeichnis' },
			ip: who.ip
		});
	await audit({
		category: 'security',
		action: 'role.granted',
		actorId: who.personId,
		areaId: area.id,
		entityType: 'person',
		entityId: personId,
		details: {
			role,
			bis: bis ? bis.toISOString() : null,
			...(vorher ? { bisVorher: vorher.bis ? vorher.bis.toISOString() : null } : {})
		},
		ip: who.ip
	});
	if (role === 'verwaltung') {
		// System-Admins erfahren, wer Bereichsverwaltung bekommt (Hinweis ohne Namen)
		const admins = await db
			.select({ id: persons.id })
			.from(persons)
			.where(and(eq(persons.systemAdmin, true), eq(persons.status, 'active')));
		await notify(
			admins.map((a) => a.id),
			{
				areaId: null,
				kind: 'rolle_verwaltung',
				label: `Neue Bereichsverwaltung in ${area.name}`.slice(0, 80),
				// Je Person ein Hinweis; ein ungelesener wird beim nächsten Bereich ersetzt, die
				// Seite der Person zeigt alle Bereiche.
				link: `/verwaltung/personen/${personId}`
			},
			who.personId
		);
	}
	return { ok: true, personId };
}

async function personAusVerzeichnis(neu: {
	oid: string;
	name: string;
	mail: string;
}): Promise<{ ok: true; personId: string; neu: boolean } | { ok: false; fehler: string }> {
	const oid = neu.oid.toLowerCase();
	if (!uuidOk(oid)) return { ok: false, fehler: 'Bitte eine Person aus der Suche wählen.' };
	const [vorhanden] = await db
		.select({ id: persons.id })
		.from(persons)
		.where(eq(persons.entraOid, oid));
	if (vorhanden) return { ok: true, personId: vorhanden.id, neu: false };
	// Name und Mail nicht aus dem Formular übernehmen: noch einmal im Verzeichnis nachsehen
	const verzeichnis = await sucheImVerzeichnis(neu.mail).catch(() => []);
	const echt = verzeichnis.find((v) => v.oid === oid);
	if (!echt) return { ok: false, fehler: 'Die Person ist im Verzeichnis nicht (mehr) zu finden.' };
	const [gleicheMail] = await db
		.select({ id: persons.id })
		.from(persons)
		.where(sql`lower(${persons.email}) = lower(${echt.mail})`);
	if (gleicheMail)
		return { ok: false, fehler: 'Für diese Mailadresse gibt es schon ein anderes Konto.' };
	try {
		const [row] = await db
			.insert(persons)
			.values({ entraOid: oid, email: echt.mail, displayName: echt.name, authSource: 'entra' })
			.returning({ id: persons.id });
		return { ok: true, personId: row.id, neu: true };
	} catch (e) {
		// gleichzeitig angelegt: eindeutiger Index auf oid bzw. Mail
		const code =
			(e as { code?: string; cause?: { code?: string } })?.code ??
			(e as { cause?: { code?: string } })?.cause?.code;
		if (code === '23505')
			return { ok: false, fehler: 'Die Person wurde gerade angelegt. Bitte noch einmal suchen.' };
		throw e;
	}
}

export async function istSystemAdmin(personId: string): Promise<boolean> {
	const [p] = await db
		.select({ a: persons.systemAdmin })
		.from(persons)
		.where(eq(persons.id, personId));
	return !!p?.a;
}

/** Ablauf der eigenen Bereichsverwaltung; null = unbefristet (mindestens eine Quelle ohne Ablauf) */
export async function eigeneVerwaltungBis(personId: string, areaId: string): Promise<Date | null> {
	const zeilen = await db
		.select({ bis: personAreaRoles.validUntil })
		.from(personAreaRoles)
		.where(
			and(
				eq(personAreaRoles.personId, personId),
				eq(personAreaRoles.areaId, areaId),
				eq(personAreaRoles.role, 'verwaltung'),
				gueltig
			)
		);
	if (!zeilen.length || zeilen.some((z) => !z.bis)) return null;
	return new Date(Math.max(...zeilen.map((z) => z.bis!.getTime())));
}

export const datumKurz = (d: Date) =>
	d.toLocaleDateString('de-DE', {
		timeZone: 'Europe/Berlin',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	});

/**
 * Rolle entziehen (nur in der App vergebene; Rollen aus Gruppen ändert die Gruppe).
 * Die eigene Bereichsverwaltung und die letzte eines Bereichs lassen sich nicht entziehen.
 */
export async function rolleEntziehen(
	who: Who,
	input: { personId: string; areaId: string; role: string }
): Promise<Ergebnis> {
	if (!uuidOk(input.personId) || !uuidOk(input.areaId) || !isAreaRole(input.role))
		return { ok: false, fehler: 'Diese Rolle gibt es nicht.' };
	const role = input.role;
	if (role === 'verwaltung' && input.personId === who.personId)
		return { ok: false, fehler: 'Die eigene Bereichsverwaltung kannst du nicht entziehen.' };
	const ergebnis = await db.transaction(async (tx): Promise<Ergebnis | null> => {
		// Gleichzeitiges Entziehen im selben Bereich nacheinander (sonst bleibt evtl. niemand übrig)
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'rolle:' + input.areaId}))`);
		if (role === 'verwaltung') {
			const [r] = await tx
				.select({ n: sql<number>`count(distinct ${personAreaRoles.personId})::int` })
				.from(personAreaRoles)
				.innerJoin(
					persons,
					and(eq(persons.id, personAreaRoles.personId), eq(persons.status, 'active'))
				)
				.where(
					and(
						eq(personAreaRoles.areaId, input.areaId),
						eq(personAreaRoles.role, 'verwaltung'),
						// nur die Zeile ausnehmen, die wegfällt (dieselbe Person kann die Rolle auch aus einer Gruppe haben)
						sql`not (${personAreaRoles.personId} = ${input.personId} and ${personAreaRoles.groupId} = ${APP_GRANT})`,
						gueltig
					)
				);
			if ((r?.n ?? 0) === 0)
				return {
					ok: false,
					fehler: 'Das ist die letzte Bereichsverwaltung hier. Gib die Rolle zuerst jemand anderem.'
				};
		}
		const weg = await tx
			.delete(personAreaRoles)
			.where(
				and(
					eq(personAreaRoles.personId, input.personId),
					eq(personAreaRoles.areaId, input.areaId),
					eq(personAreaRoles.role, role),
					eq(personAreaRoles.groupId, APP_GRANT)
				)
			)
			.returning({ personId: personAreaRoles.personId });
		if (!weg.length)
			return {
				ok: false,
				fehler: 'Diese Rolle ist nicht in der App vergeben (sie kommt aus einer Gruppe).'
			};
		return null;
	});
	if (ergebnis) return ergebnis;
	await audit({
		category: 'security',
		action: 'role.revoked',
		actorId: who.personId,
		areaId: input.areaId,
		entityType: 'person',
		entityId: input.personId,
		details: { role },
		ip: who.ip
	});
	return { ok: true, personId: input.personId };
}

/** Sperren oder entsperren (nur System-Admins). Sperren beendet alle Sitzungen. */
export async function sperren(who: Who, personId: string, gesperrt: boolean): Promise<Ergebnis> {
	if (!uuidOk(personId) || personId === GELOESCHT_ID)
		return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	if (personId === who.personId)
		return { ok: false, fehler: 'Dich selbst kannst du nicht sperren.' };
	if (gesperrt && (await istSystemAdmin(personId)))
		// System-Admins kommen über die Entra-Gruppe, der Notfallzugang über seine Einrichtung
		return { ok: false, fehler: 'System-Admins und den Notfallzugang sperrst du hier nicht.' };
	const [p] = await db
		.update(persons)
		.set({
			status: gesperrt ? 'disabled' : 'active',
			// schon gesperrt: die Löschfrist beginnt nicht neu
			disabledAt: gesperrt ? sql`coalesce(${persons.disabledAt}, now())` : null
		})
		.where(eq(persons.id, personId))
		.returning({ id: persons.id });
	if (!p) return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	if (gesperrt) await endAllSessions(personId);
	await audit({
		category: 'security',
		action: gesperrt ? 'person.disabled' : 'person.enabled',
		actorId: who.personId,
		entityType: 'person',
		entityId: personId,
		ip: who.ip
	});
	return { ok: true, personId };
}

/** Alle Sitzungen einer Person beenden (nur System-Admins). */
export async function sitzungenBeenden(who: Who, personId: string): Promise<Ergebnis> {
	if (!uuidOk(personId)) return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	const [p] = await db.select({ id: persons.id }).from(persons).where(eq(persons.id, personId));
	if (!p) return { ok: false, fehler: 'Diese Person gibt es nicht.' };
	await endAllSessions(personId);
	await audit({
		category: 'security',
		action: 'sessions.ended',
		actorId: who.personId,
		entityType: 'person',
		entityId: personId,
		ip: who.ip
	});
	return { ok: true, personId };
}

/** Worker, täglich: abgelaufene Rollen löschen und protokollieren (sie gelten schon nicht mehr). */
export async function abgelaufeneRollenEntfernen(): Promise<number> {
	const weg = await db
		.delete(personAreaRoles)
		.where(and(eq(personAreaRoles.groupId, APP_GRANT), sql`${personAreaRoles.validUntil} <= now()`))
		.returning({
			personId: personAreaRoles.personId,
			areaId: personAreaRoles.areaId,
			role: personAreaRoles.role
		});
	for (const w of weg)
		await audit({
			category: 'security',
			action: 'role.expired',
			areaId: w.areaId,
			entityType: 'person',
			entityId: w.personId,
			details: { role: w.role }
		});
	return weg.length;
}

export const ROLLEN_AUSWAHL = AREA_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
