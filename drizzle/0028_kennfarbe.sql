ALTER TABLE "area_document" ADD COLUMN "color" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "area_document" ADD CONSTRAINT "area_document_color_ok" CHECK ("area_document"."color" = '' or "area_document"."color" ~ '^#[0-9a-f]{6}$');--> statement-breakpoint
GRANT UPDATE (color) ON area_document TO bestand_app;