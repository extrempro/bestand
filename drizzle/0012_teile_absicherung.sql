-- Nachprüfung 2a

-- 1. Kennungen (Suchschlüssel) im Bereich eindeutig über Träger, Fächer, Teile und
--    Mengenartikel, damit ein Scan genau eines findet. Prüfung unter einer
--    Sperre je Bereich (gleichzeitige Anlage).
CREATE FUNCTION bestand_check_code() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
	k text := NEW.search_key;
	clash boolean;
BEGIN
	IF TG_TABLE_NAME = 'location' THEN
		IF NEW.kind <> 'slot' THEN RETURN NEW; END IF;
	END IF;
	IF TG_OP = 'UPDATE' AND NEW.search_key = OLD.search_key THEN RETURN NEW; END IF;
	PERFORM pg_advisory_xact_lock(hashtextextended('codes:' || NEW.area_id::text, 13));
	SELECT (TG_TABLE_NAME <> 'carrier' AND EXISTS (SELECT 1 FROM public.carrier WHERE area_id = NEW.area_id AND search_key = k))
		OR (TG_TABLE_NAME <> 'item' AND EXISTS (SELECT 1 FROM public.item WHERE area_id = NEW.area_id AND search_key = k))
		OR (TG_TABLE_NAME <> 'stock_item' AND EXISTS (SELECT 1 FROM public.stock_item WHERE area_id = NEW.area_id AND search_key = k))
		OR (TG_TABLE_NAME <> 'location' AND EXISTS (SELECT 1 FROM public.location WHERE area_id = NEW.area_id AND kind = 'slot' AND search_key = k))
	INTO clash;
	IF clash THEN
		RAISE EXCEPTION 'Kennung im Bereich schon vergeben' USING ERRCODE = '23505';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_check_code() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER item_code_check BEFORE INSERT OR UPDATE OF search_key ON item
	FOR EACH ROW EXECUTE FUNCTION bestand_check_code();--> statement-breakpoint
CREATE TRIGGER stock_item_code_check BEFORE INSERT OR UPDATE OF search_key ON stock_item
	FOR EACH ROW EXECUTE FUNCTION bestand_check_code();--> statement-breakpoint
CREATE TRIGGER carrier_code_check BEFORE INSERT OR UPDATE OF search_key ON carrier
	FOR EACH ROW EXECUTE FUNCTION bestand_check_code();--> statement-breakpoint
CREATE TRIGGER location_code_check BEFORE INSERT OR UPDATE OF search_key ON location
	FOR EACH ROW EXECUTE FUNCTION bestand_check_code();--> statement-breakpoint

-- 2. Verlauf der Teile schreiben nur Bearbeiten und Bereichsverwaltung
DROP POLICY item_event_insert ON item_event;--> statement-breakpoint
CREATE POLICY item_event_insert ON item_event FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND person_id = bestand_person_id());--> statement-breakpoint

-- 3. Bestand nur zusammen mit einer Buchung ändern (Funktion), nie direkt
REVOKE INSERT, UPDATE ON stock_level FROM bestand_app;--> statement-breakpoint
REVOKE INSERT ON stock_event FROM bestand_app;--> statement-breakpoint
CREATE FUNCTION bestand_book_stock(s uuid, slot uuid, delta integer, note text) RETURNS integer
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
	a uuid;
	q integer;
BEGIN
	SELECT area_id INTO a FROM public.stock_item WHERE id = s AND active;
	IF a IS NULL OR NOT bestand_may(a, '{verwaltung,bearbeiten,transport}') THEN
		RAISE EXCEPTION 'Mengenartikel nicht verfügbar' USING ERRCODE = '42501';
	END IF;
	IF delta = 0 OR delta NOT BETWEEN -1000000 AND 1000000 OR char_length(coalesce(note, '')) > 200 THEN
		RAISE EXCEPTION 'Buchung ungültig' USING ERRCODE = '22023';
	END IF;
	IF NOT EXISTS (
		SELECT 1 FROM public.location WHERE id = slot AND area_id = a AND kind = 'slot'
			AND slot_kind IN ('stock', 'mixed') AND active
	) THEN
		RAISE EXCEPTION 'Fach nimmt keine Mengenartikel auf' USING ERRCODE = '23514';
	END IF;
	IF delta > 0 THEN
		INSERT INTO public.stock_level (area_id, stock_item_id, slot_id, qty) VALUES (a, s, slot, delta)
			ON CONFLICT (stock_item_id, slot_id) DO UPDATE SET qty = stock_level.qty + delta
			RETURNING qty INTO q;
	ELSE
		UPDATE public.stock_level SET qty = qty + delta
			WHERE stock_item_id = s AND slot_id = slot AND qty + delta >= 0
			RETURNING qty INTO q;
		IF q IS NULL THEN
			RAISE EXCEPTION 'Bestand reicht nicht' USING ERRCODE = 'P0001';
		END IF;
	END IF;
	INSERT INTO public.stock_event (area_id, stock_item_id, slot_id, delta, note, person_id)
		VALUES (a, s, slot, delta, note, bestand_person_id());
	RETURN q;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_book_stock(uuid, uuid, integer, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_book_stock(uuid, uuid, integer, text) TO bestand_app;--> statement-breakpoint

-- 4. Höchstens 8 Fotos je Teil, auch bei gleichzeitigen Uploads
CREATE FUNCTION bestand_check_photos() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtextextended('photos:' || NEW.item_id::text, 17));
	IF (SELECT count(*) FROM public.item_photo WHERE item_id = NEW.item_id) >= 8 THEN
		RAISE EXCEPTION 'Höchstens 8 Fotos je Teil' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_check_photos() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER item_photo_count BEFORE INSERT ON item_photo
	FOR EACH ROW EXECUTE FUNCTION bestand_check_photos();
