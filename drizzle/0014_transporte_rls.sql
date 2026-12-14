-- Transporte (Spec Kap. 3, 6.4): lesen jede Rolle im Bereich; anfragen
-- Bearbeiten und Bereichsverwaltung; antworten nur Transport;
-- annehmen und zurückziehen die anfragende Person (oder die Bereichsverwaltung).
-- Die Übergänge prüft zusätzlich ein Trigger, damit sie auch ohne Prüfung im
-- Code gelten. Nie löschen.
-- Benachrichtigungen schreibt nur der Server (Besitzer); die Person liest und
-- markiert nur ihre eigenen.

GRANT SELECT, INSERT ON transport, transport_line, transport_event TO bestand_app;--> statement-breakpoint
GRANT UPDATE (status, starts_at, ends_at, proposed_starts_at, proposed_ends_at, answer_note, updated_at) ON transport TO bestand_app;--> statement-breakpoint
GRANT UPDATE (done_at) ON transport_line TO bestand_app;--> statement-breakpoint
GRANT USAGE ON SEQUENCE transport_event_id_seq TO bestand_app;--> statement-breakpoint
GRANT SELECT, UPDATE (read_at) ON notification TO bestand_app;--> statement-breakpoint

ALTER TABLE transport ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY transport_select ON transport FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY transport_insert ON transport FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND requested_by = bestand_person_id()
		AND status = 'requested' AND proposed_starts_at IS NULL AND answer_note IS NULL);--> statement-breakpoint
CREATE POLICY transport_update ON transport FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'));--> statement-breakpoint

ALTER TABLE transport_line ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY transport_line_select ON transport_line FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY transport_line_insert ON transport_line FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND done_at IS NULL);--> statement-breakpoint
CREATE POLICY transport_line_update ON transport_line FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,transport}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,transport}'));--> statement-breakpoint

ALTER TABLE transport_event ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY transport_event_select ON transport_event FOR SELECT TO bestand_app USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY transport_event_insert ON transport_event FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}') AND person_id = bestand_person_id());--> statement-breakpoint

ALTER TABLE notification ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY notification_select ON notification FOR SELECT TO bestand_app USING (person_id = bestand_person_id());--> statement-breakpoint
CREATE POLICY notification_update ON notification FOR UPDATE TO bestand_app
	USING (person_id = bestand_person_id()) WITH CHECK (person_id = bestand_person_id());--> statement-breakpoint

-- Übergänge je Rolle (nur für die App-Rolle; der Besitzer bleibt frei für Wartung)
CREATE OR REPLACE FUNCTION bestand_check_transport() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	answerer boolean;
	requester boolean;
BEGIN
	IF current_user <> 'bestand_app' THEN
		RETURN NEW;
	END IF;
	IF OLD.status IN ('done', 'withdrawn') THEN
		RAISE EXCEPTION 'Transport ist abgeschlossen' USING ERRCODE = '23514';
	END IF;
	answerer := bestand_may(NEW.area_id, '{transport}');
	requester := NEW.requested_by = bestand_person_id() OR bestand_may(NEW.area_id, '{verwaltung}');
	IF NEW.status = 'withdrawn' THEN
		IF NOT requester THEN
			RAISE EXCEPTION 'Nur die anfragende Person zieht zurück' USING ERRCODE = '42501';
		END IF;
	ELSIF OLD.status = 'proposed' AND NEW.status = 'confirmed' THEN
		-- Vorschlag annehmen: Termin wird der vorgeschlagene
		IF NOT requester OR NEW.starts_at IS DISTINCT FROM OLD.proposed_starts_at
			OR NEW.ends_at IS DISTINCT FROM OLD.proposed_ends_at THEN
			RAISE EXCEPTION 'Vorschlag nicht angenommen' USING ERRCODE = '42501';
		END IF;
	ELSIF NEW.status IS DISTINCT FROM OLD.status
		OR NEW.proposed_starts_at IS DISTINCT FROM OLD.proposed_starts_at
		OR NEW.proposed_ends_at IS DISTINCT FROM OLD.proposed_ends_at
		OR NEW.answer_note IS DISTINCT FROM OLD.answer_note THEN
		IF NOT answerer THEN
			RAISE EXCEPTION 'Nur Transport antwortet' USING ERRCODE = '42501';
		END IF;
	END IF;
	-- Termin selbst ändert sich nur beim Annehmen eines Vorschlags
	IF (NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at)
		AND NOT (OLD.status = 'proposed' AND NEW.status = 'confirmed') THEN
		RAISE EXCEPTION 'Termin nicht änderbar' USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER transport_check BEFORE UPDATE ON transport
	FOR EACH ROW EXECUTE FUNCTION bestand_check_transport();--> statement-breakpoint

-- Zeilen nur zu einem Transport desselben Bereichs, solange er offen ist;
-- Teil und Träger dürfen nicht ausgesondert bzw. ausgemustert sein.
CREATE OR REPLACE FUNCTION bestand_check_transport_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF current_user <> 'bestand_app' THEN
		RETURN NEW;
	END IF;
	IF TG_OP = 'INSERT' THEN
		IF NOT EXISTS (SELECT 1 FROM transport t WHERE t.id = NEW.transport_id AND t.status = 'requested'
			AND t.requested_by = bestand_person_id()) THEN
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
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER transport_line_check BEFORE INSERT ON transport_line
	FOR EACH ROW EXECUTE FUNCTION bestand_check_transport_line();
