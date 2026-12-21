ALTER TYPE "public"."area_role" ADD VALUE 'gast';--> statement-breakpoint
ALTER TYPE "public"."auth_source" ADD VALUE 'gast';--> statement-breakpoint
CREATE TABLE "guest_invite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"totp_key_enc" text,
	CONSTRAINT "guest_invite_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "access_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guest_invite" ADD CONSTRAINT "guest_invite_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_invite" ADD CONSTRAINT "guest_invite_created_by_person_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guest_invite_person_idx" ON "guest_invite" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_gast" CHECK (("person"."auth_source"::text = 'gast') = ("person"."access_until" is not null) and ("person"."auth_source"::text <> 'gast' or not "person"."system_admin"));--> statement-breakpoint
-- Gäste (nur Rolle gast) haben keine Merklisten, auch nicht über die Datenbank (seit 0.62.0).
-- Als Text verglichen: neue Enum-Werte sind in derselben Transaktion noch nicht nutzbar.
DROP POLICY watchlist_select ON watchlist;--> statement-breakpoint
CREATE POLICY watchlist_select ON watchlist FOR SELECT TO bestand_app
	USING ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND (owner_id = bestand_person_id()
		OR (shared AND bestand_has_area_role(owner_id, area_id))));--> statement-breakpoint
DROP POLICY watchlist_insert ON watchlist;--> statement-breakpoint
CREATE POLICY watchlist_insert ON watchlist FOR INSERT TO bestand_app
	WITH CHECK ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND owner_id = bestand_person_id());--> statement-breakpoint
DROP POLICY watchlist_update ON watchlist;--> statement-breakpoint
CREATE POLICY watchlist_update ON watchlist FOR UPDATE TO bestand_app
	USING ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND owner_id = bestand_person_id())
	WITH CHECK ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND owner_id = bestand_person_id());--> statement-breakpoint
DROP POLICY watchlist_entry_select ON watchlist_entry;--> statement-breakpoint
CREATE POLICY watchlist_entry_select ON watchlist_entry FOR SELECT TO bestand_app
	USING ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND EXISTS (SELECT 1 FROM watchlist w WHERE w.id = watchlist_id));--> statement-breakpoint
DROP POLICY watchlist_entry_insert ON watchlist_entry;--> statement-breakpoint
CREATE POLICY watchlist_entry_insert ON watchlist_entry FOR INSERT TO bestand_app
	WITH CHECK ((bestand_may_read(area_id) AND NOT bestand_area_roles(area_id)::text[] <@ '{gast}'::text[]) AND EXISTS (
		SELECT 1 FROM watchlist w WHERE w.id = watchlist_id AND w.owner_id = bestand_person_id()));
