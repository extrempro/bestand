-- Teile, Fotos, Mengenartikel (Spec Kap. 3, 6.1): lesen jede Rolle im Bereich;
-- erfassen und ändern Bearbeiten und Bereichsverwaltung; Bestand buchen auch
-- Transport (Tätigkeit „lagern“). Nie löschen außer Fotos eines Teils.
-- Verarbeitete Dateien schreibt nur der Worker (Besitzer-Verbindung).

GRANT SELECT, INSERT ON item, item_event, file, item_photo, stock_item, stock_level, stock_event TO bestand_app;--> statement-breakpoint
GRANT UPDATE (title, attributes, size, condition, status, value_cents, origin_country, weight_grams, tag_ids, check_id, carrier_id, slot_id, note, updated_at) ON item TO bestand_app;--> statement-breakpoint
GRANT UPDATE (title, unit, min_qty, active) ON stock_item TO bestand_app;--> statement-breakpoint
GRANT UPDATE (qty) ON stock_level TO bestand_app;--> statement-breakpoint
GRANT UPDATE (sort) ON item_photo TO bestand_app;--> statement-breakpoint
GRANT DELETE ON item_photo TO bestand_app;--> statement-breakpoint
GRANT USAGE ON SEQUENCE item_event_id_seq, stock_event_id_seq TO bestand_app;--> statement-breakpoint

ALTER TABLE item ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_select ON item FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY item_insert ON item FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_update ON item FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint

ALTER TABLE item_event ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_event_select ON item_event FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY item_event_insert ON item_event FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}') AND person_id = bestand_person_id());--> statement-breakpoint

ALTER TABLE file ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY file_select ON file FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY file_insert ON file FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND status = 'pending' AND sha256 IS NULL AND width IS NULL AND height IS NULL);--> statement-breakpoint

ALTER TABLE item_photo ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_photo_select ON item_photo FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY item_photo_insert ON item_photo FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_photo_update ON item_photo FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_photo_delete ON item_photo FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint

ALTER TABLE stock_item ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY stock_item_select ON stock_item FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY stock_item_insert ON stock_item FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY stock_item_update ON stock_item FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint

ALTER TABLE stock_level ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY stock_level_select ON stock_level FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY stock_level_insert ON stock_level FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'));--> statement-breakpoint
CREATE POLICY stock_level_update ON stock_level FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'));--> statement-breakpoint

ALTER TABLE stock_event ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY stock_event_select ON stock_event FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY stock_event_insert ON stock_event FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}') AND person_id = bestand_person_id());--> statement-breakpoint

-- Nächste Nummer einer Art vergeben (Kennung = Vorsilbe + Nummer). Die App-Rolle
-- darf next_number nicht selbst ändern; die Funktion prüft das Recht im Bereich.
CREATE FUNCTION bestand_next_number(t uuid) RETURNS integer
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
	a uuid;
	n integer;
BEGIN
	SELECT area_id INTO a FROM public.item_type WHERE id = t AND active;
	IF a IS NULL OR NOT bestand_may(a, '{verwaltung,bearbeiten}') THEN
		RAISE EXCEPTION 'Art nicht verfügbar' USING ERRCODE = '42501';
	END IF;
	UPDATE public.item_type SET next_number = next_number + 1 WHERE id = t RETURNING next_number - 1 INTO n;
	RETURN n;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_next_number(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_next_number(uuid) TO bestand_app;--> statement-breakpoint

-- Teile: Tags und Prüfstatus nur aus dem eigenen Katalog; Fach nur für lose Teile
CREATE FUNCTION bestand_check_item() RETURNS trigger
	LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
	IF cardinality(NEW.tag_ids) > 0 AND (
		SELECT count(*) FROM catalog_entry
		WHERE id = ANY (NEW.tag_ids) AND area_id = NEW.area_id AND catalog = 'tag'
	) <> cardinality(NEW.tag_ids) THEN
		RAISE EXCEPTION 'Tag ungültig' USING ERRCODE = '23514';
	END IF;
	IF NEW.check_id IS NOT NULL AND NOT EXISTS (
		SELECT 1 FROM catalog_entry WHERE id = NEW.check_id AND area_id = NEW.area_id AND catalog = 'check'
	) THEN
		RAISE EXCEPTION 'Prüfstatus ungültig' USING ERRCODE = '23514';
	END IF;
	IF NEW.slot_id IS NOT NULL AND NEW.slot_id IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.slot_id END)
		AND NOT EXISTS (
			SELECT 1 FROM location WHERE id = NEW.slot_id AND area_id = NEW.area_id
				AND kind = 'slot' AND slot_kind IN ('parts', 'mixed') AND active
		) THEN
		RAISE EXCEPTION 'Fach nimmt keine Teile auf' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER item_check BEFORE INSERT OR UPDATE OF tag_ids, check_id, slot_id ON item
	FOR EACH ROW EXECUTE FUNCTION bestand_check_item();--> statement-breakpoint

-- Mengenartikel: Bestand nur in Fächern für Mengenartikel oder gemischt
CREATE FUNCTION bestand_check_stock_slot() RETURNS trigger
	LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
	IF TG_OP = 'INSERT' AND NOT EXISTS (
		SELECT 1 FROM location WHERE id = NEW.slot_id AND area_id = NEW.area_id
			AND kind = 'slot' AND slot_kind IN ('stock', 'mixed') AND active
	) THEN
		RAISE EXCEPTION 'Fach nimmt keine Mengenartikel auf' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER stock_level_check BEFORE INSERT ON stock_level
	FOR EACH ROW EXECUTE FUNCTION bestand_check_stock_slot();
