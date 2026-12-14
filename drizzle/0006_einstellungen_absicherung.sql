ALTER TABLE "attribute_def" ADD CONSTRAINT "attribute_def_name_len" CHECK (char_length("attribute_def"."name") between 2 and 40);--> statement-breakpoint
ALTER TABLE "attribute_def" ADD CONSTRAINT "attribute_def_choices" CHECK (jsonb_typeof("attribute_def"."choices") = 'array' and jsonb_array_length("attribute_def"."choices") <= 200 and octet_length("attribute_def"."choices"::text) <= 32000);--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_label_len" CHECK (char_length("catalog_entry"."label") between 1 and 40);--> statement-breakpoint
ALTER TABLE "item_type" ADD CONSTRAINT "item_type_name_len" CHECK (char_length("item_type"."name") between 2 and 40);--> statement-breakpoint
-- Nachprüfung 1b-2: Rechte der App-Rolle enger (nur, was der Code braucht)
-- INSERT bleibt für die ganze Tabelle (Drizzle nennt alle Spalten); next_number
-- legt die Richtlinie fest, bis Etappe 2 die Kennungsvergabe freigibt.
REVOKE UPDATE ON catalog_entry, item_type, attribute_def FROM bestand_app;--> statement-breakpoint
GRANT UPDATE (label, active) ON catalog_entry TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name, size_kind, active) ON item_type TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name, choices, required, active) ON attribute_def TO bestand_app;--> statement-breakpoint
DROP POLICY item_type_insert ON item_type;--> statement-breakpoint
CREATE POLICY item_type_insert ON item_type FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}') AND next_number = 1);--> statement-breakpoint

-- Ort außerhalb: nur Einträge des Katalogs „Orte außerhalb“, beim Setzen nur aktive
CREATE FUNCTION bestand_check_place() RETURNS trigger
	LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
	pid uuid;
	old_pid uuid;
	ok boolean;
BEGIN
	IF TG_TABLE_NAME = 'carrier' THEN
		pid := NEW.outside_place_id;
		IF TG_OP = 'UPDATE' THEN old_pid := OLD.outside_place_id; END IF;
	ELSE
		pid := NEW.to_place_id;
	END IF;
	IF pid IS NULL OR pid IS NOT DISTINCT FROM old_pid THEN
		RETURN NEW;
	END IF;
	SELECT catalog = 'place' AND active INTO ok
		FROM catalog_entry WHERE id = pid AND area_id = NEW.area_id;
	IF ok IS NOT TRUE THEN
		RAISE EXCEPTION 'Ort außerhalb ungültig' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER carrier_place_check BEFORE INSERT OR UPDATE OF outside_place_id ON carrier
	FOR EACH ROW EXECUTE FUNCTION bestand_check_place();--> statement-breakpoint
CREATE TRIGGER carrier_movement_place_check BEFORE INSERT ON carrier_movement
	FOR EACH ROW EXECUTE FUNCTION bestand_check_place();
