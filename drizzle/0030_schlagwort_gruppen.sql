CREATE TABLE "tag_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tag_group_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "tag_group_name_len" CHECK (char_length("tag_group"."name") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD COLUMN "proposed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD COLUMN "proposed_by" uuid;--> statement-breakpoint
ALTER TABLE "tag_group" ADD CONSTRAINT "tag_group_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tag_group_name_key" ON "tag_group" USING btree ("area_id",lower("name"));--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_proposed_by_person_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_tag_ids_gin" ON "item" USING gin ("tag_ids");--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_group_tag" CHECK ("catalog_entry"."group_id" is null or "catalog_entry"."catalog" = 'tag');--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_proposed_tag" CHECK (not "catalog_entry"."proposed" or "catalog_entry"."catalog" = 'tag');--> statement-breakpoint
-- Gruppe nur aus demselben Bereich; Löschen der Gruppe lässt die Schlagworte ohne Gruppe
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_group_fk" FOREIGN KEY ("group_id", "area_id") REFERENCES "tag_group"("id", "area_id") ON DELETE SET NULL ("group_id");--> statement-breakpoint

-- Gruppen: lesen jede Rolle im Bereich, ändern nur Bereichsverwaltung
GRANT SELECT, INSERT, DELETE ON tag_group TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name, sort) ON tag_group TO bestand_app;--> statement-breakpoint
ALTER TABLE tag_group ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tag_group_select ON tag_group FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY tag_group_insert ON tag_group FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY tag_group_update ON tag_group FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY tag_group_delete ON tag_group FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

-- Schlagworte: Bereichsverwaltung ordnet Gruppen zu und übernimmt Vorschläge
GRANT UPDATE (group_id, proposed) ON catalog_entry TO bestand_app;--> statement-breakpoint
-- Vorschlagen: auch „Bearbeiten“, aber nur ein Schlagwort, als Vorschlag der eigenen Person, ohne Gruppe, aktiv
DROP POLICY catalog_entry_insert ON catalog_entry;--> statement-breakpoint
CREATE POLICY catalog_entry_insert ON catalog_entry FOR INSERT TO bestand_app
	WITH CHECK (
		(bestand_may(area_id, '{verwaltung}') AND (NOT proposed OR proposed_by = bestand_person_id()))
		OR (
			bestand_may(area_id, '{bearbeiten}')
			AND catalog = 'tag'
			AND proposed
			AND active
			AND group_id IS NULL
			AND proposed_by = bestand_person_id()
		)
	);
