CREATE TYPE "public"."area_role" AS ENUM('verwaltung', 'bearbeiten', 'transport', 'lesen');--> statement-breakpoint
CREATE TYPE "public"."audit_category" AS ENUM('security', 'admin');--> statement-breakpoint
CREATE TYPE "public"."auth_source" AS ENUM('entra', 'local');--> statement-breakpoint
CREATE TYPE "public"."person_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TABLE "area_role_mapping" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" text NOT NULL,
	"area_id" uuid NOT NULL,
	"role" "area_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);
--> statement-breakpoint
CREATE TABLE "area" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"profiles" text[] DEFAULT '{}'::text[] NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "area_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"category" "audit_category" NOT NULL,
	"action" text NOT NULL,
	"actor_id" uuid,
	"area_id" uuid,
	"entity_type" text,
	"entity_id" text,
	"details" jsonb,
	"ip_prefix" text
);
--> statement-breakpoint
CREATE TABLE "local_credential" (
	"person_id" uuid PRIMARY KEY NOT NULL,
	"login_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"totp_key_enc" text NOT NULL,
	"totp_last_step" integer,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"last_failed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "local_credential_login_name_unique" UNIQUE("login_name")
);
--> statement-breakpoint
CREATE TABLE "person_area_role" (
	"person_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"role" "area_role" NOT NULL,
	"group_id" text NOT NULL,
	CONSTRAINT "person_area_role_person_id_area_id_role_group_id_pk" PRIMARY KEY("person_id","area_id","role","group_id")
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entra_oid" text,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"auth_source" "auth_source" NOT NULL,
	"status" "person_status" DEFAULT 'active' NOT NULL,
	"system_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"auth_method" "auth_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"ip_prefix" text
);
--> statement-breakpoint
ALTER TABLE "area_role_mapping" ADD CONSTRAINT "area_role_mapping_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "area_role_mapping" ADD CONSTRAINT "area_role_mapping_created_by_person_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_person_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_credential" ADD CONSTRAINT "local_credential_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD CONSTRAINT "person_area_role_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD CONSTRAINT "person_area_role_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "area_role_mapping_key" ON "area_role_mapping" USING btree ("group_id","area_id","role");--> statement-breakpoint
CREATE INDEX "audit_log_at_idx" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "person_area_role_area_idx" ON "person_area_role" USING btree ("area_id");--> statement-breakpoint
CREATE UNIQUE INDEX "person_entra_oid_key" ON "person" USING btree ("entra_oid");--> statement-breakpoint
CREATE UNIQUE INDEX "person_email_key" ON "person" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "session_person_idx" ON "session" USING btree ("person_id");