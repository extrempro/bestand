-- Erledigt setzen nur für Träger-Zeilen (Stapler-Aufträge, Etappe 3c);
-- Zeilen mit losen Teilen erledigt „Transport“ nur über den ganzen Transport.
CREATE OR REPLACE FUNCTION bestand_check_transport_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF current_user <> 'bestand_app' THEN
		RETURN NEW;
	END IF;
	IF TG_OP = 'INSERT' THEN
		IF NOT EXISTS (SELECT 1 FROM transport t WHERE t.id = NEW.transport_id AND t.status = 'requested'
			AND t.requested_by = bestand_person_id() AND t.created_at = now()) THEN
			RAISE EXCEPTION 'Zeilen nur beim Anfragen' USING ERRCODE = '42501';
		END IF;
		IF NEW.item_id IS NOT NULL AND EXISTS (SELECT 1 FROM item i WHERE i.id = NEW.item_id AND i.status = 'retired') THEN
			RAISE EXCEPTION 'Teil ist ausgesondert' USING ERRCODE = '23514';
		END IF;
		IF NEW.carrier_id IS NOT NULL AND EXISTS (SELECT 1 FROM carrier c WHERE c.id = NEW.carrier_id AND NOT c.active) THEN
			RAISE EXCEPTION 'Träger ist ausgemustert' USING ERRCODE = '23514';
		END IF;
		IF (SELECT count(*) FROM transport_line l WHERE l.transport_id = NEW.transport_id) >= 50 THEN
			RAISE EXCEPTION 'Höchstens 50 Zeilen' USING ERRCODE = '23514';
		END IF;
	ELSE
		IF OLD.done_at IS NOT NULL OR NEW.done_at IS NULL OR NEW.carrier_id IS NULL
			OR NOT EXISTS (SELECT 1 FROM transport t WHERE t.id = NEW.transport_id AND t.status IN ('confirmed', 'tentative')) THEN
			RAISE EXCEPTION 'Zeile nicht änderbar' USING ERRCODE = '23514';
		END IF;
	END IF;
	RETURN NEW;
END $$;
