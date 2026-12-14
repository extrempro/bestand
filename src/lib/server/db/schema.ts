/**
 * Datenbankschema (Spec Kap. 9). Neutrale Namen; fachliche Bezeichnungen
 * eines Bereichs stehen nur in den Daten (area.name, später Arten und Merkmale).
 *
 * Row Level Security: Die Richtlinien stehen in den Migrationen (drizzle/),
 * weil drizzle-kit sie nicht vollständig abbildet. Neue Tabellen mit
 * area_id bekommen immer eine Richtlinie über bestand_may_read / bestand_may.
 */
import { sql } from 'drizzle-orm';
import {
	bigserial,
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { AREA_ROLES } from '../../roles.ts';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const authSourceEnum = pgEnum('auth_source', ['entra', 'local']);
export const personStatusEnum = pgEnum('person_status', ['active', 'disabled']);
export const areaRoleEnum = pgEnum('area_role', AREA_ROLES);
export const auditCategoryEnum = pgEnum('audit_category', ['security', 'admin']);

/**
 * Personen, die sich anmelden. Nur, was für Anmeldung und Nachvollziehbarkeit
 * nötig ist (Spec Kap. 11): keine Maße, keine Zuordnung zu Teilen.
 */
export const persons = pgTable(
	'person',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Objekt-ID in Entra; bei lokalen Konten leer */
		entraOid: text('entra_oid'),
		email: text('email').notNull(),
		displayName: text('display_name').notNull(),
		authSource: authSourceEnum('auth_source').notNull(),
		status: personStatusEnum('status').notNull().default('active'),
		/** Aus der Admin-Gruppe in Entra bzw. immer bei lokalen Notfallkonten */
		systemAdmin: boolean('system_admin').notNull().default(false),
		createdAt: createdAt(),
		lastLoginAt: timestamp('last_login_at', { withTimezone: true })
	},
	(t) => [
		uniqueIndex('person_entra_oid_key').on(t.entraOid),
		uniqueIndex('person_email_key').on(sql`lower(${t.email})`)
	]
);

/** Lokaler Notfallzugang (nur System-Admins): Passwort und TOTP. */
export const localCredentials = pgTable('local_credential', {
	personId: uuid('person_id')
		.primaryKey()
		.references(() => persons.id, { onDelete: 'cascade' }),
	loginName: text('login_name').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	/** TOTP-Schlüssel, verschlüsselt mit ENCRYPTION_KEY (crypto.ts) */
	totpKeyEnc: text('totp_key_enc').notNull(),
	/** Zuletzt angenommener Zeitschritt: derselbe Code gilt nur einmal */
	totpLastStep: integer('totp_last_step'),
	failedAttempts: integer('failed_attempts').notNull().default(0),
	lastFailedAt: timestamp('last_failed_at', { withTimezone: true }),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

/** Sitzungen: im Cookie ein zufälliges Token, hier nur sein SHA-256. */
export const sessions = pgTable(
	'session',
	{
		id: text('id').primaryKey(),
		personId: uuid('person_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		authMethod: authSourceEnum('auth_method').notNull(),
		createdAt: createdAt(),
		lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		userAgent: text('user_agent'),
		ipPrefix: text('ip_prefix')
	},
	(t) => [index('session_person_idx').on(t.personId)]
);

/** Bereiche (Spec Kap. 1.2). Name und Kürzel kommen aus der Verwaltung. */
export const areas = pgTable('area', {
	id: uuid('id').primaryKey().defaultRandom(),
	/** Kurzname für Adressen, z. B. „bereich-a“ */
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	/** Bereichsprofile (Spec Kap. 6.10), ab Etappe 1b */
	profiles: text('profiles')
		.array()
		.notNull()
		.default(sql`'{}'::text[]`),
	settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
	active: boolean('active').notNull().default(true),
	createdAt: createdAt()
});

/** Zuordnung Entra-Gruppe → Rolle in einem Bereich (Spec Kap. 3). */
export const areaRoleMappings = pgTable(
	'area_role_mapping',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		groupId: text('group_id').notNull(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		role: areaRoleEnum('role').notNull(),
		createdAt: createdAt(),
		createdBy: uuid('created_by').references(() => persons.id, { onDelete: 'set null' })
	},
	(t) => [uniqueIndex('area_role_mapping_key').on(t.groupId, t.areaId, t.role)]
);

/**
 * Rollen einer Person je Bereich, bei jeder Anmeldung aus den Gruppen neu
 * berechnet. Grundlage der Richtlinien (bestand_area_roles). Mit der Gruppe,
 * aus der die Rolle stammt: Wird eine Zuordnung entfernt, endet die Rolle sofort.
 */
export const personAreaRoles = pgTable(
	'person_area_role',
	{
		personId: uuid('person_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		role: areaRoleEnum('role').notNull(),
		groupId: text('group_id').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.personId, t.areaId, t.role, t.groupId] }),
		index('person_area_role_area_idx').on(t.areaId)
	]
);

/**
 * Protokoll sicherheitsrelevanter Ereignisse (Anmeldung, Rechte, Notfallzugang,
 * Verwaltung). Nie Passwörter, Tokens oder fachliche Inhalte.
 */
export const auditLog = pgTable(
	'audit_log',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
		category: auditCategoryEnum('category').notNull(),
		action: text('action').notNull(),
		actorId: uuid('actor_id').references(() => persons.id, { onDelete: 'set null' }),
		areaId: uuid('area_id').references(() => areas.id, { onDelete: 'set null' }),
		entityType: text('entity_type'),
		entityId: text('entity_id'),
		details: jsonb('details').$type<Record<string, unknown>>(),
		ipPrefix: text('ip_prefix')
	},
	(t) => [index('audit_log_at_idx').on(t.at)]
);
