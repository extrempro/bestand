CREATE TABLE "area_document" (
	"area_id" uuid PRIMARY KEY NOT NULL,
	"sender" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "area_document_sender_len" CHECK (char_length("area_document"."sender") <= 400)
);
--> statement-breakpoint
ALTER TABLE "area_document" ADD CONSTRAINT "area_document_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Lesen jede Rolle des Bereichs (Belege), ändern nur die Bereichsverwaltung
GRANT SELECT, INSERT ON area_document TO bestand_app;--> statement-breakpoint
GRANT UPDATE (sender, updated_at) ON area_document TO bestand_app;--> statement-breakpoint
ALTER TABLE area_document ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY area_document_select ON area_document FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY area_document_insert ON area_document FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY area_document_update ON area_document FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}')) WITH CHECK (bestand_may(area_id, '{verwaltung}'));
