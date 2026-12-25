/**
 * Datenbankschema (Spec Kap. 9). Neutrale Namen; fachliche Bezeichnungen
 * eines Bereichs stehen nur in den Daten (area.name, Arten, Merkmale).
 *
 * Row Level Security: Die Richtlinien stehen in den Migrationen (drizzle/),
 * weil drizzle-kit sie nicht vollständig abbildet. Neue Tabellen mit
 * area_id bekommen immer eine Richtlinie: lesen über
 * `area_id = ANY ((SELECT bestand_read_areas())::uuid[])` (einmal je Abfrage, seit 0.49.0),
 * schreiben über bestand_may.
 */
import { sql } from 'drizzle-orm';
import {
	bigserial,
	boolean,
	check,
	date,
	foreignKey,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import type { NumberScheme } from '../../lager.ts';
import { ATTRIBUTE_TYPES, CATALOGS, SIZE_KINDS, type Choice } from '../../bereich.ts';
import { CONDITIONS, ITEM_STATUSES, type AttributeValue } from '../../teile.ts';
import { AREA_ROLES } from '../../roles.ts';
import { TRANSPORT_STATUSES } from '../../transporte.ts';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** entra, local (Notfallzugang), gast (seit 0.62.0: Gastkonto mit Passwort und TOTP) */
export const authSourceEnum = pgEnum('auth_source', ['entra', 'local', 'gast']);
export const personStatusEnum = pgEnum('person_status', ['active', 'disabled']);
export const areaRoleEnum = pgEnum('area_role', AREA_ROLES);
export const auditCategoryEnum = pgEnum('audit_category', ['security', 'admin']);
export const locationKindEnum = pgEnum('location_kind', ['block', 'surface', 'slot']);
export const slotKindEnum = pgEnum('slot_kind', ['carrier', 'parts', 'mixed', 'stock', 'locked']);
export const sizeKindEnum = pgEnum('size_kind', SIZE_KINDS);
export const attributeTypeEnum = pgEnum('attribute_type', ATTRIBUTE_TYPES);
export const catalogEnum = pgEnum('catalog', CATALOGS);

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
		/** Darstellung der Oberfläche (auto, hell, dunkel); nur die Person selbst ändert sie */
		appearance: text('appearance').notNull().default('auto'),
		/** Führung beim ersten Anmelden beendet oder abgebrochen (nur, ob sie noch kommt) */
		guidedAt: timestamp('guided_at', { withTimezone: true }),
		createdAt: createdAt(),
		lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
		/** Nur Gastkonten: Zugang endet dann (höchstens 6 Monate ab Einladung, seit 0.62.0) */
		accessUntil: timestamp('access_until', { withTimezone: true }),
		/** Gesperrt seit; ab hier läuft die Löschfrist (konten.ts, seit 0.67.0) */
		disabledAt: timestamp('disabled_at', { withTimezone: true }),
		/** In Entra nicht mehr gefunden seit (täglicher Abgleich, seit 0.67.0) */
		entraMissingSince: timestamp('entra_missing_since', { withTimezone: true })
	},
	(t) => [
		uniqueIndex('person_entra_oid_key').on(t.entraOid),
		uniqueIndex('person_email_key').on(sql`lower(${t.email})`),
		check('person_appearance', sql`${t.appearance} in ('auto', 'hell', 'dunkel')`),
		check(
			'person_gast',
			sql`(${t.authSource}::text = 'gast') = (${t.accessUntil} is not null) and (${t.authSource}::text <> 'gast' or not ${t.systemAdmin})`
		)
	]
);

/** Lokale Anmeldung mit Passwort und TOTP: Notfallzugang (System-Admins) und Gäste (Kennung = Mail). */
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
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

/**
 * Einladung eines Gastes (seit 0.62.0): einmal gültiger Link, 72 Stunden. Im Link ein
 * zufälliges Token, hier nur sein SHA-256. Den TOTP-Schlüssel legt die Einrichtungsseite beim
 * ersten Öffnen an (verschlüsselt), damit QR-Code und Prüfung zusammenpassen.
 */
export const guestInvites = pgTable(
	'guest_invite',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		personId: uuid('person_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull().unique(),
		createdBy: uuid('created_by').references(() => persons.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true }),
		totpKeyEnc: text('totp_key_enc')
	},
	(t) => [index('guest_invite_person_idx').on(t.personId)]
);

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
	/** Bereichsprofile (Spec Kap. 6.10): schalten Funktionen des Bereichs */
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
 * Seit 0.60.0 auch in der App vergebene Rollen (group_id = APP_GRANT); die bleiben bei
 * der Anmeldung erhalten und enden mit valid_until.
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
		/** Entra-Gruppe, aus der die Rolle stammt, oder APP_GRANT für in der App vergebene (seit 0.60.0) */
		groupId: text('group_id').notNull(),
		/** Nur bei in der App vergebenen Rollen: wer, wann, bis wann (danach gilt sie nicht mehr) */
		grantedBy: uuid('granted_by').references(() => persons.id, { onDelete: 'set null' }),
		grantedAt: timestamp('granted_at', { withTimezone: true }),
		validUntil: timestamp('valid_until', { withTimezone: true })
	},
	(t) => [
		primaryKey({ columns: [t.personId, t.areaId, t.role, t.groupId] }),
		index('person_area_role_area_idx').on(t.areaId),
		check('person_area_role_app', sql`${t.groupId} <> 'app' or ${t.grantedAt} is not null`)
	]
);

/** Quelle „in der App vergeben“ in person_area_role.group_id (Entra-Gruppen sind GUIDs) */
export const APP_GRANT = 'app';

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

/**
 * Lagerorte (Spec Kap. 6.2): Lagerblock (Raster) oder Fläche (Felder) und
 * darunter die Fächer bzw. Felder. Bezeichnungen kommen aus den Daten.
 */
export const locations = pgTable(
	'location',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		kind: locationKindEnum('kind').notNull(),
		/** Lagerblock bzw. Fläche, zu der ein Fach gehört */
		parentId: uuid('parent_id'),
		/** Angezeigte Bezeichnung, z. B. „07 B 03“ oder „Feld 1“ */
		label: text('label').notNull(),
		/** Bezeichnung ohne Leerzeichen, Trennzeichen und führende Nullen (Suche, Scan) */
		searchKey: text('search_key').notNull(),
		/** Ort des Lagerblocks bzw. der Fläche (frei, z. B. „Lager“) */
		site: text('site'),
		/** Lagerblock: Raster und Nummernschema */
		scheme: jsonb('scheme').$type<NumberScheme>(),
		/** Fach: Position im Raster (Feld einer Fläche: nur place) */
		row: integer('row'),
		level: integer('level'),
		place: integer('place'),
		/** Fach: Fassung in halben Plätzen */
		capacityHalves: integer('capacity_halves'),
		slotKind: slotKindEnum('slot_kind'),
		sort: integer('sort').notNull().default(0),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		unique('location_id_area_key').on(t.id, t.areaId),
		foreignKey({
			name: 'location_parent_fk',
			columns: [t.parentId, t.areaId],
			foreignColumns: [t.id, t.areaId]
		}).onDelete('cascade'),
		index('location_area_search_idx').on(t.areaId, t.searchKey),
		// Fächer im Bereich eindeutig nach Suchschlüssel (Scan findet genau ein Fach)
		uniqueIndex('location_slot_search_key')
			.on(t.areaId, t.searchKey)
			.where(sql`${t.kind} = 'slot'`),
		index('location_parent_idx').on(t.parentId, t.sort),
		check(
			'location_slot_fields',
			sql`(${t.kind} = 'slot') = (${t.parentId} is not null and ${t.capacityHalves} is not null and ${t.slotKind} is not null)`
		),
		check(
			'location_capacity',
			sql`${t.capacityHalves} is null or ${t.capacityHalves} between 1 and 8`
		)
	]
);

/** Frühere Bezeichnungen umbenannter Felder, 90 Tage auffindbar. */
export const locationAliases = pgTable(
	'location_alias',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id').notNull(),
		locationId: uuid('location_id').notNull(),
		label: text('label').notNull(),
		searchKey: text('search_key').notNull(),
		validUntil: timestamp('valid_until', { withTimezone: true }).notNull()
	},
	(t) => [
		foreignKey({
			name: 'location_alias_location_fk',
			columns: [t.locationId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}).onDelete('cascade'),
		index('location_alias_search_idx').on(t.areaId, t.searchKey)
	]
);

/** Trägertypen je Bereich: Größe in halben Plätzen, Maße, Tragfähigkeit. */
export const carrierTypes = pgTable(
	'carrier_type',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sizeHalves: integer('size_halves').notNull(),
		outerDims: text('outer_dims'),
		innerDims: text('inner_dims'),
		maxLoadKg: integer('max_load_kg'),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		unique('carrier_type_id_area_key').on(t.id, t.areaId),
		uniqueIndex('carrier_type_name_key').on(t.areaId, sql`lower(${t.name})`),
		check('carrier_type_size', sql`${t.sizeHalves} between 1 and 8`)
	]
);

/** Zulässige Trägertypen je Fach; kein Eintrag = alle Typen zulässig. */
export const slotCarrierTypes = pgTable(
	'slot_carrier_type',
	{
		areaId: uuid('area_id').notNull(),
		slotId: uuid('slot_id').notNull(),
		carrierTypeId: uuid('carrier_type_id').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.slotId, t.carrierTypeId] }),
		foreignKey({
			name: 'slot_carrier_type_slot_fk',
			columns: [t.slotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'slot_carrier_type_type_fk',
			columns: [t.carrierTypeId, t.areaId],
			foreignColumns: [carrierTypes.id, carrierTypes.areaId]
		}).onDelete('cascade')
	]
);

/** Träger (z. B. Wagen) mit eigener Kennung; steht in einem Fach oder außerhalb. */
export const carriers = pgTable(
	'carrier',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		code: text('code').notNull(),
		searchKey: text('search_key').notNull(),
		carrierTypeId: uuid('carrier_type_id').notNull(),
		slotId: uuid('slot_id'),
		/** Außerhalb des Lagers: Ort aus dem Katalog „Orte außerhalb“ */
		outsidePlaceId: uuid('outside_place_id'),
		/** Früher frei beschriebener Ort (bis 0.2.0); wird nur noch angezeigt */
		outsideNote: text('outside_note'),
		ready: boolean('ready').notNull().default(false),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		unique('carrier_id_area_key').on(t.id, t.areaId),
		uniqueIndex('carrier_code_key').on(t.areaId, t.searchKey),
		index('carrier_slot_idx').on(t.slotId),
		foreignKey({
			name: 'carrier_type_fk',
			columns: [t.carrierTypeId, t.areaId],
			foreignColumns: [carrierTypes.id, carrierTypes.areaId]
		}),
		foreignKey({
			name: 'carrier_slot_fk',
			columns: [t.slotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		foreignKey({
			name: 'carrier_place_fk',
			columns: [t.outsidePlaceId, t.areaId],
			foreignColumns: [catalogEntries.id, catalogEntries.areaId]
		})
	]
);

/** Verlauf der Träger: was, wer, wann, von, nach (Spec Kap. 9 „movement“). */
export const carrierMovements = pgTable(
	'carrier_movement',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		areaId: uuid('area_id').notNull(),
		carrierId: uuid('carrier_id').notNull(),
		fromSlotId: uuid('from_slot_id'),
		toSlotId: uuid('to_slot_id'),
		/** Ort außerhalb beim Auslagern (Katalog) */
		toPlaceId: uuid('to_place_id'),
		note: text('note'),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'carrier_movement_carrier_fk',
			columns: [t.carrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}).onDelete('cascade'),
		// Von und nach immer im selben Bereich wie die Bewegung (Fächer werden nie gelöscht, nur gesperrt)
		foreignKey({
			name: 'carrier_movement_from_fk',
			columns: [t.fromSlotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		foreignKey({
			name: 'carrier_movement_to_fk',
			columns: [t.toSlotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		foreignKey({
			name: 'carrier_movement_place_fk',
			columns: [t.toPlaceId, t.areaId],
			foreignColumns: [catalogEntries.id, catalogEntries.areaId]
		}),
		index('carrier_movement_carrier_idx').on(t.carrierId, t.at),
		// Löschfrist im Verlauf: nur Einträge mit Namen
		index('carrier_movement_frist_idx')
			.on(t.at)
			.where(sql`person_id is not null`)
	]
);

/**
 * Kataloge je Bereich (Spec Kap. 8): Schlagworte, Prüfstatus, Orte außerhalb.
 * Einträge werden nicht gelöscht, nur ausgeblendet (Verlauf bleibt lesbar).
 */
/**
 * Gruppen für Schlagworte (seit 0.53.0): je Gruppe ein Filter in der Liste.
 * Anlegen, umbenennen, ordnen und löschen nur Bereichsverwaltung.
 */
export const tagGroups = pgTable(
	'tag_group',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sort: integer('sort').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [
		unique('tag_group_id_area_key').on(t.id, t.areaId),
		uniqueIndex('tag_group_name_key').on(t.areaId, sql`lower(${t.name})`),
		check('tag_group_name_len', sql`char_length(${t.name}) between 1 and 40`)
	]
);

export const catalogEntries = pgTable(
	'catalog_entry',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		catalog: catalogEnum('catalog').notNull(),
		label: text('label').notNull(),
		sort: integer('sort').notNull().default(0),
		active: boolean('active').notNull().default(true),
		/** nur Schlagworte: Gruppe (optional) */
		groupId: uuid('group_id'),
		/** nur Schlagworte: von „Bearbeiten“ vorgeschlagen, wartet auf die Bereichsverwaltung */
		proposed: boolean('proposed').notNull().default(false),
		proposedBy: uuid('proposed_by').references(() => persons.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [
		unique('catalog_entry_id_area_key').on(t.id, t.areaId),
		uniqueIndex('catalog_entry_label_key').on(t.areaId, t.catalog, sql`lower(${t.label})`),
		check('catalog_entry_label_len', sql`char_length(${t.label}) between 1 and 40`),
		check('catalog_entry_group_tag', sql`${t.groupId} is null or ${t.catalog} = 'tag'`),
		check('catalog_entry_proposed_tag', sql`not ${t.proposed} or ${t.catalog} = 'tag'`)
	]
);

/**
 * Arten je Bereich (Spec Kap. 1.2, 8): Größenart und Kennungsaufbau
 * (Vorsilbe + fortlaufende Nummer, z. B. „PD-0001“).
 */
export const itemTypes = pgTable(
	'item_type',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sizeKind: sizeKindEnum('size_kind').notNull().default('none'),
		codePrefix: text('code_prefix').notNull(),
		codeSeparator: text('code_separator').notNull().default('-'),
		codeDigits: integer('code_digits').notNull().default(4),
		/** Nächste freie Nummer, wird beim Erfassen eines Teils hochgezählt */
		nextNumber: integer('next_number').notNull().default(1),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		unique('item_type_id_area_key').on(t.id, t.areaId),
		uniqueIndex('item_type_name_key').on(t.areaId, sql`lower(${t.name})`),
		uniqueIndex('item_type_prefix_key').on(t.areaId, t.codePrefix),
		check('item_type_prefix', sql`${t.codePrefix} ~ '^[A-Z]{1,4}$'`),
		check('item_type_separator', sql`${t.codeSeparator} in ('', '-')`),
		check('item_type_digits', sql`${t.codeDigits} between 3 and 6`),
		check('item_type_next', sql`${t.nextNumber} >= 1`),
		check('item_type_name_len', sql`char_length(${t.name}) between 2 and 40`)
	]
);

/** Merkmale je Bereich (Spec Kap. 1.2, 9): Typ, Auswahlwerte, Pflicht. */
export const attributeDefs = pgTable(
	'attribute_def',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		type: attributeTypeEnum('type').notNull(),
		choices: jsonb('choices').$type<Choice[]>().notNull().default([]),
		required: boolean('required').notNull().default(false),
		sort: integer('sort').notNull().default(0),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('attribute_def_name_key').on(t.areaId, sql`lower(${t.name})`),
		check('attribute_def_name_len', sql`char_length(${t.name}) between 2 and 40`),
		check(
			'attribute_def_choices',
			sql`jsonb_typeof(${t.choices}) = 'array' and jsonb_array_length(${t.choices}) <= 200 and octet_length(${t.choices}::text) <= 32000`
		)
	]
);

export const projectSourceEnum = pgEnum('project_source', ['import', 'manual']);

/**
 * Projekte (Spec Kap. 6.5): aus der Terminplan-Schnittstelle oder von Hand
 * angelegt, für alle Bereiche gemeinsam. Nicht mehr gelieferte Projekte bleiben
 * (beendet). Ein Projekt von Hand kann mit einem gelieferten zusammengeführt
 * werden (`mergedIntoId`).
 */
export const projects = pgTable(
	'project',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		source: projectSourceEnum('source').notNull(),
		/** Kennung in der Schnittstelle (nur bei source = import) */
		externalKey: text('external_key'),
		title: text('title').notNull(),
		subtitle: text('subtitle'),
		category: text('category'),
		ended: boolean('ended').notNull().default(false),
		mergedIntoId: uuid('merged_into_id'),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
		createdAt: createdAt(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		uniqueIndex('project_external_key').on(t.externalKey),
		foreignKey({
			name: 'project_merged_fk',
			columns: [t.mergedIntoId],
			foreignColumns: [t.id]
		}),
		check('project_source_key', sql`(${t.source} = 'import') = (${t.externalKey} is not null)`),
		check('project_title_len', sql`char_length(${t.title}) between 1 and 120`),
		check('project_merge_manual', sql`${t.mergedIntoId} is null or ${t.source} = 'manual'`)
	]
);

/**
 * Kürzel und Stichtag eines Projekts (seit 0.69.0). Eigene Tabelle: gilt auch für gelieferte
 * Projekte, deren Zeile nur der Worker schreibt; ein Abruf überschreibt nichts davon.
 */
export const projectLabels = pgTable(
	'project_label',
	{
		projectId: uuid('project_id')
			.primaryKey()
			.references(() => projects.id, { onDelete: 'cascade' }),
		shortCode: text('short_code'),
		startsOn: date('starts_on', { mode: 'string' }),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		uniqueIndex('project_label_code_key').on(t.shortCode),
		check(
			'project_label_code',
			sql`${t.shortCode} is null or ${t.shortCode} ~ '^[A-ZÄÖÜ0-9]{1,8}$'`
		),
		check('project_label_date', sql`${t.startsOn} between '1900-01-01' and '2199-12-31'`)
	]
);

/** Termine eines Projekts aus der Schnittstelle (nur lesen). */
export const scheduleEvents = pgTable(
	'schedule_event',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		externalKey: text('external_key').notNull(),
		startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
		endsAt: timestamp('ends_at', { withTimezone: true }),
		location: text('location'),
		kind: text('kind')
	},
	(t) => [
		uniqueIndex('schedule_event_key').on(t.projectId, t.externalKey),
		index('schedule_event_start_idx').on(t.startsAt)
	]
);

/** Einstellungen der Anwendung (z. B. Feldzuordnung der Schnittstelle); nur Besitzer-Verbindung. */
export const appSettings = pgTable('app_setting', {
	key: text('key').primaryKey(),
	value: jsonb('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	updatedBy: uuid('updated_by')
});

/** Abrufe der Schnittstelle (Stand für die Verwaltung). */
export const importRuns = pgTable(
	'import_run',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		ok: boolean('ok').notNull().default(false),
		/** Übernommen (nur wenn ok) */
		applied: boolean('applied').notNull().default(false),
		projects: integer('projects'),
		events: integer('events'),
		skippedProjects: integer('skipped_projects'),
		skippedEvents: integer('skipped_events'),
		reason: text('reason')
	},
	(t) => [index('import_run_started_idx').on(t.startedAt)]
);

export const itemConditionEnum = pgEnum('item_condition', CONDITIONS);
export const itemStatusEnum = pgEnum('item_status', ITEM_STATUSES);
export const fileStatusEnum = pgEnum('file_status', ['pending', 'ready', 'failed']);

/**
 * Teile (Spec Kap. 1.2, 6.1, 9): Einzelstücke mit Kennung aus der Art.
 * Lagerort: auf einem Träger oder direkt in einem Fach (nie beides).
 */
export const items = pgTable(
	'item',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		itemTypeId: uuid('item_type_id').notNull(),
		code: text('code').notNull(),
		searchKey: text('search_key').notNull(),
		title: text('title').notNull(),
		attributes: jsonb('attributes').$type<Record<string, AttributeValue>>().notNull().default({}),
		size: text('size'),
		condition: itemConditionEnum('condition').notNull().default('good'),
		status: itemStatusEnum('status').notNull().default('stock'),
		valueCents: integer('value_cents'),
		originCountry: text('origin_country'),
		weightGrams: integer('weight_grams'),
		tagIds: uuid('tag_ids')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		checkId: uuid('check_id'),
		carrierId: uuid('carrier_id'),
		slotId: uuid('slot_id'),
		note: text('note'),
		createdAt: createdAt(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		unique('item_id_area_key').on(t.id, t.areaId),
		uniqueIndex('item_code_key').on(t.areaId, t.searchKey),
		index('item_carrier_idx').on(t.carrierId),
		index('item_slot_idx').on(t.slotId),
		index('item_type_idx').on(t.itemTypeId),
		foreignKey({
			name: 'item_type_fk',
			columns: [t.itemTypeId, t.areaId],
			foreignColumns: [itemTypes.id, itemTypes.areaId]
		}),
		foreignKey({
			name: 'item_carrier_fk',
			columns: [t.carrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}),
		foreignKey({
			name: 'item_slot_fk',
			columns: [t.slotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		foreignKey({
			name: 'item_check_fk',
			columns: [t.checkId, t.areaId],
			foreignColumns: [catalogEntries.id, catalogEntries.areaId]
		}),
		check('item_one_place', sql`${t.carrierId} is null or ${t.slotId} is null`),
		check('item_title_len', sql`char_length(${t.title}) between 2 and 120`),
		check('item_value', sql`${t.valueCents} is null or ${t.valueCents} between 0 and 100000000000`),
		check('item_weight', sql`${t.weightGrams} is null or ${t.weightGrams} between 0 and 100000000`),
		check('item_country', sql`${t.originCountry} is null or ${t.originCountry} ~ '^[A-Z]{2}$'`),
		check(
			'item_attributes',
			sql`jsonb_typeof(${t.attributes}) = 'object' and octet_length(${t.attributes}::text) <= 16000`
		),
		check('item_tags', sql`cardinality(${t.tagIds}) <= 20`),
		// Filter nach Schlagworten (enthält alle gewählten)
		index('item_tag_ids_gin').using('gin', t.tagIds)
	]
);

/** Projekte eines Teils (mehrere möglich, seit 0.69.0). Eigene Tabelle, weil Gäste sie nicht sehen. */
export const itemProjects = pgTable(
	'item_project',
	{
		itemId: uuid('item_id').notNull(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		areaId: uuid('area_id').notNull(),
		createdAt: createdAt()
	},
	(t) => [
		primaryKey({ columns: [t.itemId, t.projectId] }),
		index('item_project_project_idx').on(t.projectId, t.areaId),
		foreignKey({
			name: 'item_project_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}).onDelete('cascade')
	]
);

/** Verlauf der Teile (nur anfügen): angelegt, umgelagert, Status, geändert. */
export const itemEvents = pgTable(
	'item_event',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		areaId: uuid('area_id').notNull(),
		itemId: uuid('item_id').notNull(),
		kind: text('kind').notNull(),
		fromCarrierId: uuid('from_carrier_id'),
		fromSlotId: uuid('from_slot_id'),
		toCarrierId: uuid('to_carrier_id'),
		toSlotId: uuid('to_slot_id'),
		details: jsonb('details').$type<Record<string, unknown>>(),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'item_event_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'item_event_from_carrier_fk',
			columns: [t.fromCarrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}),
		foreignKey({
			name: 'item_event_to_carrier_fk',
			columns: [t.toCarrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}),
		foreignKey({
			name: 'item_event_from_slot_fk',
			columns: [t.fromSlotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		foreignKey({
			name: 'item_event_to_slot_fk',
			columns: [t.toSlotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		check('item_event_kind', sql`${t.kind} in ('created', 'moved', 'status', 'edited', 'photo')`),
		index('item_event_item_idx').on(t.itemId, t.at),
		// Löschfrist im Verlauf: nur Einträge mit Namen
		index('item_event_frist_idx')
			.on(t.at)
			.where(sql`person_id is not null`)
	]
);

/**
 * Dateien (Spec Kap. 9): Ablage nach SHA-256 auf dem Volume, Auslieferung nur
 * nach Rechteprüfung. Bilder kodiert der Worker neu (ohne Metadaten).
 */
export const files = pgTable(
	'file',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		/** SHA-256 der neu kodierten Datei (nach der Verarbeitung) */
		sha256: text('sha256'),
		mime: text('mime').notNull(),
		size: integer('size').notNull(),
		width: integer('width'),
		height: integer('height'),
		status: fileStatusEnum('status').notNull().default('pending'),
		createdAt: createdAt()
	},
	(t) => [
		unique('file_id_area_key').on(t.id, t.areaId),
		check('file_sha', sql`${t.sha256} is null or ${t.sha256} ~ '^[0-9a-f]{64}$'`),
		check('file_mime', sql`${t.mime} in ('image/jpeg', 'image/png', 'image/webp')`),
		index('file_pending_idx').on(t.status)
	]
);

/** Fotos eines Teils. */
export const itemPhotos = pgTable(
	'item_photo',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id').notNull(),
		itemId: uuid('item_id').notNull(),
		fileId: uuid('file_id').notNull(),
		sort: integer('sort').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [
		foreignKey({
			name: 'item_photo_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'item_photo_file_fk',
			columns: [t.fileId, t.areaId],
			foreignColumns: [files.id, files.areaId]
		}).onDelete('cascade'),
		uniqueIndex('item_photo_file_key').on(t.fileId),
		index('item_photo_item_idx').on(t.itemId, t.sort)
	]
);

/** Mengenartikel (Spec Kap. 1.2): ohne Einzelkennung, Bestand je Fach. */
export const stockItems = pgTable(
	'stock_item',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		itemTypeId: uuid('item_type_id').notNull(),
		code: text('code').notNull(),
		searchKey: text('search_key').notNull(),
		title: text('title').notNull(),
		unit: text('unit').notNull().default('Stück'),
		minQty: integer('min_qty'),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [
		unique('stock_item_id_area_key').on(t.id, t.areaId),
		uniqueIndex('stock_item_code_key').on(t.areaId, t.searchKey),
		foreignKey({
			name: 'stock_item_type_fk',
			columns: [t.itemTypeId, t.areaId],
			foreignColumns: [itemTypes.id, itemTypes.areaId]
		}),
		check('stock_item_title_len', sql`char_length(${t.title}) between 2 and 120`),
		check('stock_item_unit_len', sql`char_length(${t.unit}) between 1 and 20`),
		check('stock_item_min', sql`${t.minQty} is null or ${t.minQty} between 0 and 1000000`)
	]
);

/** Bestand eines Mengenartikels je Fach. */
export const stockLevels = pgTable(
	'stock_level',
	{
		areaId: uuid('area_id').notNull(),
		stockItemId: uuid('stock_item_id').notNull(),
		slotId: uuid('slot_id').notNull(),
		qty: integer('qty').notNull().default(0)
	},
	(t) => [
		primaryKey({ columns: [t.stockItemId, t.slotId] }),
		foreignKey({
			name: 'stock_level_item_fk',
			columns: [t.stockItemId, t.areaId],
			foreignColumns: [stockItems.id, stockItems.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'stock_level_slot_fk',
			columns: [t.slotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		check('stock_level_qty', sql`${t.qty} between 0 and 1000000`)
	]
);

/** Verlauf der Mengenartikel (nur anfügen): Zugang, Abgang, Umbuchung. */
export const stockEvents = pgTable(
	'stock_event',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		areaId: uuid('area_id').notNull(),
		stockItemId: uuid('stock_item_id').notNull(),
		slotId: uuid('slot_id').notNull(),
		delta: integer('delta').notNull(),
		note: text('note'),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'stock_event_item_fk',
			columns: [t.stockItemId, t.areaId],
			foreignColumns: [stockItems.id, stockItems.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'stock_event_slot_fk',
			columns: [t.slotId, t.areaId],
			foreignColumns: [locations.id, locations.areaId]
		}),
		check('stock_event_delta', sql`${t.delta} <> 0 and ${t.delta} between -1000000 and 1000000`),
		index('stock_event_item_idx').on(t.stockItemId, t.at),
		// Löschfrist im Verlauf: nur Einträge mit Namen
		index('stock_event_frist_idx')
			.on(t.at)
			.where(sql`person_id is not null`)
	]
);

// ---------------------------------------------------------------------------
// Transporte (Spec Kap. 6.4) und Benachrichtigungen (Kap. 7)
// ---------------------------------------------------------------------------

export const transportStatusEnum = pgEnum('transport_status', TRANSPORT_STATUSES);
export const transportTargetEnum = pgEnum('transport_target', ['place', 'store']);

/** Transportanfrage: Träger und/oder Teile nach einem Ort außerhalb oder ins Lager. */
export const transports = pgTable(
	'transport',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		/** fortlaufend je Bereich, für Hinweise („Transport 12“) */
		number: integer('number').notNull(),
		status: transportStatusEnum('status').notNull().default('requested'),
		target: transportTargetEnum('target').notNull(),
		targetPlaceId: uuid('target_place_id'),
		startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
		/** gesetzt bei Zeitraum, leer bei festem Termin */
		endsAt: timestamp('ends_at', { withTimezone: true }),
		proposedStartsAt: timestamp('proposed_starts_at', { withTimezone: true }),
		proposedEndsAt: timestamp('proposed_ends_at', { withTimezone: true }),
		projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
		note: text('note'),
		answerNote: text('answer_note'),
		requestedBy: uuid('requested_by').references(() => persons.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		unique('transport_id_area_key').on(t.id, t.areaId),
		uniqueIndex('transport_number_key').on(t.areaId, t.number),
		index('transport_starts_idx').on(t.areaId, t.startsAt),
		foreignKey({
			name: 'transport_place_fk',
			columns: [t.targetPlaceId, t.areaId],
			foreignColumns: [catalogEntries.id, catalogEntries.areaId]
		}),
		check('transport_number_pos', sql`${t.number} > 0`),
		check(
			'transport_target_place',
			sql`(${t.target} = 'place') = (${t.targetPlaceId} is not null)`
		),
		check('transport_range', sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
		check(
			'transport_proposed_range',
			sql`${t.proposedEndsAt} is null or (${t.proposedStartsAt} is not null and ${t.proposedEndsAt} > ${t.proposedStartsAt})`
		),
		check('transport_note_len', sql`char_length(${t.note}) <= 500`),
		check('transport_answer_len', sql`char_length(${t.answerNote}) <= 500`)
	]
);

/** Träger oder Teil eines Transports; Herkunft als Text zum Zeitpunkt der Anfrage. */
export const transportLines = pgTable(
	'transport_line',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id').notNull(),
		transportId: uuid('transport_id').notNull(),
		carrierId: uuid('carrier_id'),
		itemId: uuid('item_id'),
		fromLabel: text('from_label'),
		/** erledigt (Stapler-Auftrag, Etappe 3c) */
		doneAt: timestamp('done_at', { withTimezone: true })
	},
	(t) => [
		foreignKey({
			name: 'transport_line_transport_fk',
			columns: [t.transportId, t.areaId],
			foreignColumns: [transports.id, transports.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'transport_line_carrier_fk',
			columns: [t.carrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}),
		foreignKey({
			name: 'transport_line_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}),
		check('transport_line_one', sql`(${t.carrierId} is null) <> (${t.itemId} is null)`),
		uniqueIndex('transport_line_carrier_key').on(t.transportId, t.carrierId),
		uniqueIndex('transport_line_item_key').on(t.transportId, t.itemId),
		index('transport_line_transport_idx').on(t.transportId)
	]
);

/** Verlauf eines Transports (nur anfügen): angefragt, beantwortet, angenommen, zurückgezogen. */
export const transportEvents = pgTable(
	'transport_event',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		areaId: uuid('area_id').notNull(),
		transportId: uuid('transport_id').notNull(),
		kind: text('kind').notNull(),
		status: transportStatusEnum('status').notNull(),
		details: jsonb('details').$type<Record<string, unknown>>(),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'transport_event_transport_fk',
			columns: [t.transportId, t.areaId],
			foreignColumns: [transports.id, transports.areaId]
		}).onDelete('cascade'),
		index('transport_event_transport_idx').on(t.transportId, t.at)
	]
);

/**
 * Benachrichtigung in der App (Kap. 7): ohne fachliche Inhalte und ohne Namen
 * anderer, nur „Es gibt Neuigkeiten zu …“ mit Link. Schreibt nur der Server
 * (Besitzer-Verbindung); lesen und als gelesen markieren nur die Person selbst.
 */
export const notifications = pgTable(
	'notification',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		personId: uuid('person_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		areaId: uuid('area_id').references(() => areas.id, { onDelete: 'cascade' }),
		kind: text('kind').notNull(),
		label: text('label').notNull(),
		link: text('link').notNull(),
		createdAt: createdAt(),
		readAt: timestamp('read_at', { withTimezone: true }),
		/** Push noch zu senden (Worker); beim Auffrischen wieder gesetzt */
		pushPending: boolean('push_pending').notNull().default(true)
	},
	(t) => [
		index('notification_person_idx').on(t.personId, t.createdAt),
		// je Person und Seite höchstens ein ungelesener Hinweis (kein Fluten)
		uniqueIndex('notification_unread_key')
			.on(t.personId, t.link)
			.where(sql`${t.readAt} is null`),
		check('notification_label_len', sql`char_length(${t.label}) between 1 and 80`),
		check('notification_link', sql`${t.link} ~ '^/[a-z0-9/_-]{0,200}$'`)
	]
);

/**
 * Push-Anmeldung eines Geräts (Spec Kap. 7, Etappe 3b). Gehört einer Person;
 * mit Sitzung („nur bis zum Abmelden“) wird sie mit der Sitzung gelöscht.
 * Nur der Server liest und schreibt (Besitzer-Verbindung), die App-Rolle hat
 * keinen Zugriff.
 */
export const pushSubscriptions = pgTable(
	'push_subscription',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		personId: uuid('person_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		sessionId: text('session_id').references(() => sessions.id, { onDelete: 'cascade' }),
		endpoint: text('endpoint').notNull(),
		p256dh: text('p256dh').notNull(),
		auth: text('auth').notNull(),
		createdAt: createdAt(),
		lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
		failures: integer('failures').notNull().default(0)
	},
	(t) => [
		uniqueIndex('push_subscription_endpoint_key').on(t.endpoint),
		index('push_subscription_person_idx').on(t.personId),
		check('push_subscription_endpoint_len', sql`char_length(${t.endpoint}) <= 1000`)
	]
);

/**
 * Rückmeldung an die System-Admins (Fehler oder Idee), mit Name der Person.
 * Nur der Server liest und schreibt (Besitzer-Verbindung), die App-Rolle hat
 * keinen Zugriff. Erledigte werden nach 90 Tagen gelöscht (docs/datenschutz.md).
 */
export const feedback = pgTable(
	'feedback',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		kind: text('kind').notNull(),
		text: text('text').notNull(),
		/** Seite, von der aus die Rückmeldung kam (nur Pfad) */
		page: text('page'),
		appVersion: text('app_version').notNull(),
		/** Technische Angaben (seit 0.57.0, freiwillig): feste Schlüssel, Größe begrenzt */
		technik: jsonb('technik'),
		createdAt: createdAt(),
		doneAt: timestamp('done_at', { withTimezone: true })
	},
	(t) => [
		index('feedback_created_idx').on(t.createdAt),
		check('feedback_kind', sql`${t.kind} in ('fehler', 'idee')`),
		check('feedback_text_len', sql`char_length(${t.text}) between 3 and 2000`),
		check(
			'feedback_page',
			sql`${t.page} is null or (${t.page} ~ '^/[A-Za-z0-9/_.-]{0,200}$' and position('//' in ${t.page}) = 0 and position('/.' in ${t.page}) = 0)`
		),
		check('feedback_version', sql`char_length(${t.appVersion}) <= 40`),
		check(
			'feedback_technik',
			sql`${t.technik} is null or (jsonb_typeof(${t.technik}) = 'object' and octet_length(${t.technik}::text) <= 8192)`
		)
	]
);

/**
 * Bild zu einer Rückmeldung (seit 0.57.0): höchstens eins je Rückmeldung. Der Worker kodiert
 * das hochgeladene Bild neu (WebP, ohne Metadaten) und legt es nach SHA-256 ab; das Original
 * wird gelöscht. Wie feedback nur über die Besitzer-Verbindung, nur System-Admins sehen es.
 */
export const feedbackImages = pgTable(
	'feedback_image',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		feedbackId: uuid('feedback_id')
			.notNull()
			.references(() => feedback.id, { onDelete: 'cascade' }),
		status: text('status').notNull().default('pending'),
		sha256: text('sha256'),
		width: integer('width'),
		height: integer('height'),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('feedback_image_feedback_uq').on(t.feedbackId),
		check(
			'feedback_image_status',
			sql`${t.status} in ('pending', 'processing', 'ready', 'failed')`
		),
		check(
			'feedback_image_ready',
			sql`${t.status} <> 'ready' or (${t.sha256} ~ '^[0-9a-f]{64}$' and ${t.width} between 1 and 4096 and ${t.height} between 1 and 4096)`
		)
	]
);

/**
 * Ausgehende Mails (Etappe 4a): schreibt nur der Server, versendet der Worker
 * über Microsoft Graph. Nur Text, nur an erlaubte Domains. Gesendete und
 * endgültig gescheiterte werden nach 30 Tagen gelöscht.
 */
export const mailOutbox = pgTable(
	'mail_outbox',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		kind: text('kind').notNull(),
		toAddress: text('to_address').notNull(),
		subject: text('subject').notNull(),
		body: text('body').notNull(),
		createdAt: createdAt(),
		attempts: integer('attempts').notNull().default(0),
		nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
		sentAt: timestamp('sent_at', { withTimezone: true }),
		failedAt: timestamp('failed_at', { withTimezone: true }),
		/** Nur ein kurzer Code (z. B. „graph-403“), nie die Antwort selbst */
		lastError: text('last_error')
	},
	(t) => [
		index('mail_outbox_due_idx')
			.on(t.nextAttemptAt)
			.where(sql`sent_at is null and failed_at is null`),
		check('mail_outbox_to_len', sql`char_length(${t.toAddress}) <= 254`),
		check('mail_outbox_subject_len', sql`char_length(${t.subject}) between 1 and 120`),
		check('mail_outbox_body_len', sql`char_length(${t.body}) between 1 and 10000`)
	]
);

/**
 * Mindestbestand (Etappe 4a): Zustand je Mengenartikel, damit ein Unterschreiten
 * nur einmal gemeldet wird (höchstens einmal in 24 Stunden). Nur der Worker.
 */
export const stockAlerts = pgTable('stock_alert', {
	stockItemId: uuid('stock_item_id')
		.primaryKey()
		.references(() => stockItems.id, { onDelete: 'cascade' }),
	areaId: uuid('area_id')
		.notNull()
		.references(() => areas.id, { onDelete: 'cascade' }),
	below: boolean('below').notNull().default(false),
	notifiedAt: timestamp('notified_at', { withTimezone: true })
});

/**
 * Merklisten (Etappe 4b, Spec Kap. 6.9): eigene Listen je Bereich; geteilte
 * Listen sehen alle mit einer Rolle im Bereich, ändern nur die Besitzerin.
 */
export const watchlists = pgTable(
	'watchlist',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		ownerId: uuid('owner_id')
			.notNull()
			.references(() => persons.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		shared: boolean('shared').notNull().default(false),
		createdAt: createdAt(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		unique('watchlist_id_area_key').on(t.id, t.areaId),
		index('watchlist_owner_idx').on(t.ownerId, t.areaId),
		check('watchlist_name_len', sql`char_length(${t.name}) between 1 and 60`)
	]
);

/** Einträge einer Merkliste: genau ein Teil, Träger oder Mengenartikel desselben Bereichs. */
export const watchlistEntries = pgTable(
	'watchlist_entry',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id').notNull(),
		watchlistId: uuid('watchlist_id').notNull(),
		itemId: uuid('item_id'),
		carrierId: uuid('carrier_id'),
		stockItemId: uuid('stock_item_id'),
		addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'watchlist_entry_list_fk',
			columns: [t.watchlistId, t.areaId],
			foreignColumns: [watchlists.id, watchlists.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'watchlist_entry_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'watchlist_entry_carrier_fk',
			columns: [t.carrierId, t.areaId],
			foreignColumns: [carriers.id, carriers.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'watchlist_entry_stock_fk',
			columns: [t.stockItemId, t.areaId],
			foreignColumns: [stockItems.id, stockItems.areaId]
		}).onDelete('cascade'),
		check(
			'watchlist_entry_one',
			sql`num_nonnulls(${t.itemId}, ${t.carrierId}, ${t.stockItemId}) = 1`
		),
		uniqueIndex('watchlist_entry_item_key').on(t.watchlistId, t.itemId),
		uniqueIndex('watchlist_entry_carrier_key').on(t.watchlistId, t.carrierId),
		uniqueIndex('watchlist_entry_stock_key').on(t.watchlistId, t.stockItemId),
		index('watchlist_entry_list_idx').on(t.watchlistId)
	]
);

/**
 * Angaben für Belege je Bereich (Etappe 4c): Absender im Kopf von Lieferschein
 * und Zoll-Warenliste. Pflegt die Bereichsverwaltung; nichts davon steht im Repo.
 */
export const areaDocuments = pgTable(
	'area_document',
	{
		areaId: uuid('area_id')
			.primaryKey()
			.references(() => areas.id, { onDelete: 'cascade' }),
		sender: text('sender').notNull().default(''),
		/** bis 0.69: Postfach der Werkstatt; seit 0.70.0 nach repair_recipient umgezogen, hier leer */
		workshopMail: text('workshop_mail').notNull().default(''),
		/** Eigene Begriffe des Bereichs (Teil, Träger, Änderungsschein), siehe lib/begriffe.ts */
		terms: jsonb('terms').notNull().default({}),
		/** Kennfarbe des Bereichs (#rrggbb) oder leer; nur Kennzeichen, nie Text (lib/farbe.ts) */
		color: text('color').notNull().default(''),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		check('area_document_sender_len', sql`char_length(${t.sender}) <= 400`),
		check('area_document_color_ok', sql`${t.color} = '' or ${t.color} ~ '^#[0-9a-f]{6}$'`),
		check(
			'area_document_terms_ok',
			sql`jsonb_typeof(${t.terms}) = 'object' and octet_length(${t.terms}::text) <= 2048`
		)
	]
);

export const REPAIR_URGENCIES = ['normal', 'eilig', 'sofort'] as const;
export const REPAIR_STATUSES = ['offen', 'in_arbeit', 'erledigt'] as const;
export const repairUrgencyEnum = pgEnum('repair_urgency', REPAIR_URGENCIES);
export const repairStatusEnum = pgEnum('repair_status', REPAIR_STATUSES);

/** Markierung auf dem Foto (Koordinaten 0–1, relativ zum Bild). */
export interface RepairMark {
	kind: 'stift' | 'pfeil' | 'kreis' | 'nummer';
	color: 'rot' | 'gelb';
	/** Stift: Punkte; Pfeil: Anfang und Spitze; Kreis: Mitte und Rand; Nummer: Ort */
	points: [number, number][];
	/** nur Nummer */
	n?: number;
}

/**
 * Änderungsscheine (Etappe 4d, Spec Kap. 6.8): für ein Teil, mit Beschreibung,
 * Dringlichkeit, optional einem Foto mit Markierungen und Texten je Nummer.
 * Anlegen Bearbeiten und Bereichsverwaltung; Status setzen auch die Werkstatt.
 */
export const repairOrders = pgTable(
	'repair_order',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		number: integer('number').notNull(),
		itemId: uuid('item_id').notNull(),
		description: text('description').notNull(),
		urgency: repairUrgencyEnum('urgency').notNull().default('normal'),
		status: repairStatusEnum('status').notNull().default('offen'),
		/** Foto: Original und markierte Fassung (vom Worker gezeichnet) */
		photoFileId: uuid('photo_file_id'),
		markedFileId: uuid('marked_file_id'),
		marks: jsonb('marks').$type<RepairMark[]>().notNull().default([]),
		/** Texte je Nummer der Markierung */
		notes: jsonb('notes').$type<{ n: number; text: string }[]>().notNull().default([]),
		/** markierte Fassung muss (neu) gezeichnet werden */
		renderPending: boolean('render_pending').notNull().default(false),
		/** Fertig bis (freiwillig, seit 0.70.0) */
		dueOn: date('due_on', { mode: 'string' }),
		createdBy: uuid('created_by').references(() => persons.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		check('repair_order_due', sql`${t.dueOn} between '2000-01-01' and '2199-12-31'`),
		unique('repair_order_id_area_key').on(t.id, t.areaId),
		uniqueIndex('repair_order_number_key').on(t.areaId, t.number),
		foreignKey({
			name: 'repair_order_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}),
		foreignKey({
			name: 'repair_order_photo_fk',
			columns: [t.photoFileId, t.areaId],
			foreignColumns: [files.id, files.areaId]
		}),
		foreignKey({
			name: 'repair_order_marked_fk',
			columns: [t.markedFileId, t.areaId],
			foreignColumns: [files.id, files.areaId]
		}),
		index('repair_order_item_idx').on(t.itemId),
		index('repair_order_render_idx')
			.on(t.renderPending)
			.where(sql`render_pending`),
		check('repair_order_description_len', sql`char_length(${t.description}) between 3 and 2000`),
		check('repair_order_marks_size', sql`pg_column_size(${t.marks}) <= 65536`),
		check('repair_order_notes_size', sql`pg_column_size(${t.notes}) <= 16384`)
	]
);

/**
 * Mögliche Empfänger von Änderungsscheinen je Bereich (seit 0.70.0): eine Person mit Rolle im
 * Bereich oder ein Postfach bzw. Verteiler mit Bezeichnung. Pflegt die Bereichsverwaltung.
 */
export const repairRecipients = pgTable(
	'repair_recipient',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'cascade' }),
		label: text('label'),
		address: text('address'),
		/** beim Anlegen vorausgewählt */
		preselected: boolean('preselected').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [
		unique('repair_recipient_id_area_key').on(t.id, t.areaId),
		uniqueIndex('repair_recipient_person_key').on(t.areaId, t.personId),
		uniqueIndex('repair_recipient_address_key').on(t.areaId, t.address),
		check(
			'repair_recipient_kind',
			sql`(${t.personId} is not null and ${t.label} is null and ${t.address} is null) or (${t.personId} is null and ${t.label} is not null and ${t.address} is not null and char_length(${t.label}) between 1 and 60 and char_length(${t.address}) between 3 and 254)`
		)
	]
);

/** Gewählte Empfänger eines Änderungsscheins (seit 0.70.0). */
export const repairOrderRecipients = pgTable(
	'repair_order_recipient',
	{
		repairId: uuid('repair_id').notNull(),
		recipientId: uuid('recipient_id').notNull(),
		areaId: uuid('area_id').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.repairId, t.recipientId] }),
		foreignKey({
			name: 'repair_order_recipient_repair_fk',
			columns: [t.repairId, t.areaId],
			foreignColumns: [repairOrders.id, repairOrders.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'repair_order_recipient_recipient_fk',
			columns: [t.recipientId, t.areaId],
			foreignColumns: [repairRecipients.id, repairRecipients.areaId]
		}).onDelete('cascade'),
		index('repair_order_recipient_idx').on(t.recipientId)
	]
);

/** Verlauf eines Änderungsscheins (angelegt, Status) – schreibt nur ein Trigger. */
export const repairEvents = pgTable(
	'repair_event',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		areaId: uuid('area_id').notNull(),
		repairId: uuid('repair_id').notNull(),
		status: repairStatusEnum('status').notNull(),
		personId: uuid('person_id').references(() => persons.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		foreignKey({
			name: 'repair_event_repair_fk',
			columns: [t.repairId, t.areaId],
			foreignColumns: [repairOrders.id, repairOrders.areaId]
		}).onDelete('cascade'),
		index('repair_event_repair_idx').on(t.repairId)
	]
);

/**
 * Zusammenstellungen (Spec Kap. 6.1, seit 0.71.0): Teile, die zusammengehören und nummeriert
 * sind („1/8“). Ein Teil gehört höchstens zu einer; die Zahl ergibt sich aus der Reihenfolge
 * der nicht ausgesonderten Teile.
 */
export const itemGroups = pgTable(
	'item_group',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		areaId: uuid('area_id')
			.notNull()
			.references(() => areas.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		createdAt: createdAt()
	},
	(t) => [
		unique('item_group_id_area_key').on(t.id, t.areaId),
		uniqueIndex('item_group_name_key').on(t.areaId, sql`lower(${t.name})`),
		check('item_group_name_len', sql`char_length(${t.name}) between 1 and 80`)
	]
);

export const itemGroupMembers = pgTable(
	'item_group_member',
	{
		itemId: uuid('item_id').primaryKey(),
		groupId: uuid('group_id').notNull(),
		areaId: uuid('area_id').notNull(),
		position: integer('position').notNull()
	},
	(t) => [
		foreignKey({
			name: 'item_group_member_item_fk',
			columns: [t.itemId, t.areaId],
			foreignColumns: [items.id, items.areaId]
		}).onDelete('cascade'),
		foreignKey({
			name: 'item_group_member_group_fk',
			columns: [t.groupId, t.areaId],
			foreignColumns: [itemGroups.id, itemGroups.areaId]
		}).onDelete('cascade'),
		index('item_group_member_group_idx').on(t.groupId, t.position)
	]
);
