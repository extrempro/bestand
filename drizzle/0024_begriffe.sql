ALTER TABLE "area_document" ADD COLUMN "terms" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "area_document" ADD CONSTRAINT "area_document_terms_ok" CHECK (jsonb_typeof("area_document"."terms") = 'object' and octet_length("area_document"."terms"::text) <= 2048);--> statement-breakpoint
-- Bereichsverwaltung darf die Begriffe ändern (Zeilenrechte wie beim Absender)
GRANT UPDATE (terms) ON area_document TO bestand_app;
