CREATE TYPE "public"."repair_status" AS ENUM('offen', 'in_arbeit', 'erledigt');--> statement-breakpoint
CREATE TYPE "public"."repair_urgency" AS ENUM('normal', 'eilig', 'sofort');--> statement-breakpoint
ALTER TYPE "public"."area_role" ADD VALUE 'werkstatt';--> statement-breakpoint
CREATE TABLE "repair_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"repair_id" uuid NOT NULL,
	"status" "repair_status" NOT NULL,
	"person_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"description" text NOT NULL,
	"urgency" "repair_urgency" DEFAULT 'normal' NOT NULL,
	"status" "repair_status" DEFAULT 'offen' NOT NULL,
	"photo_file_id" uuid,
	"marked_file_id" uuid,
	"marks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"render_pending" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_order_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "repair_order_description_len" CHECK (char_length("repair_order"."description") between 3 and 2000),
	CONSTRAINT "repair_order_marks_size" CHECK (pg_column_size("repair_order"."marks") <= 65536),
	CONSTRAINT "repair_order_notes_size" CHECK (pg_column_size("repair_order"."notes") <= 16384)
);
--> statement-breakpoint
ALTER TABLE "area_document" ADD COLUMN "workshop_mail" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repair_event" ADD CONSTRAINT "repair_event_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_event" ADD CONSTRAINT "repair_event_repair_fk" FOREIGN KEY ("repair_id","area_id") REFERENCES "public"."repair_order"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_created_by_person_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_photo_fk" FOREIGN KEY ("photo_file_id","area_id") REFERENCES "public"."file"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_marked_fk" FOREIGN KEY ("marked_file_id","area_id") REFERENCES "public"."file"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repair_event_repair_idx" ON "repair_event" USING btree ("repair_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repair_order_number_key" ON "repair_order" USING btree ("area_id","number");--> statement-breakpoint
CREATE INDEX "repair_order_item_idx" ON "repair_order" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "repair_order_render_idx" ON "repair_order" USING btree ("render_pending") WHERE render_pending;--> statement-breakpoint
-- Änderungsscheine (Etappe 4d): lesen jede Rolle des Bereichs; anlegen Bearbeiten
-- und Bereichsverwaltung (nur „offen“, als sie selbst); Status setzen zusätzlich
-- die Werkstatt (Rolle als Text verglichen: der neue Enum-Wert ist in dieser
-- Transaktion noch nicht verwendbar). Foto, Markierungen und Texte ändert die App
-- nach dem Anlegen nicht mehr (nur Spaltenrechte für Status); die markierte
-- Fassung zeichnet der Worker. Nummer und Verlauf schreibt die Datenbank.
GRANT SELECT, INSERT ON repair_order TO bestand_app;--> statement-breakpoint
GRANT UPDATE (status) ON repair_order TO bestand_app;--> statement-breakpoint
GRANT SELECT ON repair_event TO bestand_app;--> statement-breakpoint
ALTER TABLE repair_order ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY repair_order_select ON repair_order FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY repair_order_insert ON repair_order FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND created_by = bestand_person_id()
		AND status = 'offen' AND marked_file_id IS NULL);--> statement-breakpoint
CREATE POLICY repair_order_update ON repair_order FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}') OR 'werkstatt' = ANY (bestand_area_roles(area_id)::text[]))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') OR 'werkstatt' = ANY (bestand_area_roles(area_id)::text[]));--> statement-breakpoint
ALTER TABLE repair_event ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY repair_event_select ON repair_event FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
-- Nummer je Bereich, Zeitstempel und „neu zeichnen“ beim Anlegen
CREATE FUNCTION bestand_number_repair() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtextextended('repair:' || NEW.area_id::text, 17));
	SELECT coalesce(max(number), 0) + 1 INTO NEW.number FROM public.repair_order WHERE area_id = NEW.area_id;
	NEW.created_at := now();
	NEW.updated_at := now();
	IF jsonb_typeof(NEW.marks) <> 'array' OR jsonb_typeof(NEW.notes) <> 'array' THEN
		RAISE EXCEPTION 'Markierungen ungültig' USING ERRCODE = '23514';
	END IF;
	-- Foto nur als neue, noch nicht verarbeitete Datei (kein fremdes Foto des Bereichs)
	IF NEW.photo_file_id IS NOT NULL AND current_user = 'bestand_app' AND NOT EXISTS (
		SELECT 1 FROM public.file f WHERE f.id = NEW.photo_file_id AND f.status = 'pending'
			AND NOT EXISTS (SELECT 1 FROM public.item_photo p WHERE p.file_id = f.id)
			AND NOT EXISTS (SELECT 1 FROM public.repair_order r WHERE r.photo_file_id = f.id)) THEN
		RAISE EXCEPTION 'Foto ungültig' USING ERRCODE = '23514';
	END IF;
	NEW.render_pending := NEW.photo_file_id IS NOT NULL AND jsonb_array_length(NEW.marks) > 0;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_number_repair() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER repair_order_number BEFORE INSERT ON repair_order
	FOR EACH ROW EXECUTE FUNCTION bestand_number_repair();--> statement-breakpoint
-- Statuswechsel durch die App: Zeitpunkt setzt die Datenbank (Löschfrist hängt daran)
CREATE FUNCTION bestand_touch_repair() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF current_user = 'bestand_app' THEN
		NEW.updated_at := now();
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER repair_order_touch BEFORE UPDATE ON repair_order
	FOR EACH ROW EXECUTE FUNCTION bestand_touch_repair();--> statement-breakpoint
-- Verlauf: angelegt und jede Statusänderung, mit der handelnden Person
CREATE FUNCTION bestand_repair_event() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
		RETURN NULL;
	END IF;
	INSERT INTO public.repair_event (area_id, repair_id, status, person_id)
	VALUES (NEW.area_id, NEW.id, NEW.status, bestand_person_id());
	RETURN NULL;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_repair_event() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER repair_order_event AFTER INSERT OR UPDATE ON repair_order
	FOR EACH ROW EXECUTE FUNCTION bestand_repair_event();--> statement-breakpoint
GRANT UPDATE (workshop_mail) ON area_document TO bestand_app;
