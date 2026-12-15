-- Transporte (Spec Kap. 3, 6.4): lesen jede Rolle im Bereich; anfragen
-- Bearbeiten und Bereichsverwaltung; antworten nur Transport;
-- annehmen und zurückziehen die anfragende Person (oder die Bereichsverwaltung).
-- Die Übergänge prüft zusätzlich ein Trigger, damit sie auch ohne Prüfung im
-- Code gelten; den Verlauf schreibt nur ein Trigger. Nie löschen.
-- Benachrichtigungen schreibt nur der Server (Besitzer); die Person liest und
-- markiert nur ihre eigenen.

GRANT SELECT, INSERT ON transport, transport_line TO bestand_app;--> statement-breakpoint
GRANT SELECT ON transport_event TO bestand_app;--> statement-breakpoint
GRANT UPDATE (status, starts_at, ends_at, proposed_starts_at, proposed_ends_at, answer_note, updated_at) ON transport TO bestand_app;--> statement-breakpoint
GRANT UPDATE (done_at) ON transport_line TO bestand_app;--> statement-breakpoint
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

ALTER TABLE notification ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY notification_select ON notification FOR SELECT TO bestand_app USING (person_id = bestand_person_id());--> statement-breakpoint
CREATE POLICY notification_update ON notification FOR UPDATE TO bestand_app
	USING (person_id = bestand_person_id()) WITH CHECK (person_id = bestand_person_id());--> statement-breakpoint

-- Nummer und Zeitstempel beim Anlegen vergibt die Datenbank (nicht die App):
-- fortlaufend je Bereich unter einer Sperre.
CREATE OR REPLACE FUNCTION bestand_number_transport() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtext('transport:' || NEW.area_id::text));
	SELECT coalesce(max(t.number), 0) + 1 INTO NEW.number FROM public.transport t WHERE t.area_id = NEW.area_id;
	NEW.created_at := now();
	NEW.updated_at := now();
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER transport_number BEFORE INSERT ON transport
	FOR EACH ROW EXECUTE FUNCTION bestand_number_transport();--> statement-breakpoint

-- Übergänge (nur für die App-Rolle; der Besitzer bleibt frei für Wartung):
--   Transport:  angefragt/bestätigt/Vorbehalt → bestätigt, Vorbehalt, Vorschlag, erledigt
--               Vorschlag → Vorschlag (neu), erledigt
--   Anfragende Person: Vorschlag → bestätigt (Termin = Vorschlag)
--   Anfragende Person oder Bereichsverwaltung: offen → zurückgezogen
--   Abgeschlossen (erledigt, zurückgezogen): keine Änderung mehr
CREATE OR REPLACE FUNCTION bestand_check_transport() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	answerer boolean;
	requester boolean;
	same_answer boolean;
BEGIN
	IF current_user <> 'bestand_app' THEN
		RETURN NEW;
	END IF;
	IF OLD.status IN ('done', 'withdrawn') THEN
		RAISE EXCEPTION 'Transport ist abgeschlossen' USING ERRCODE = '23514';
	END IF;
	answerer := bestand_may(NEW.area_id, '{transport}');
	requester := NEW.requested_by = bestand_person_id() OR bestand_may(NEW.area_id, '{verwaltung}');
	same_answer := NEW.answer_note IS NOT DISTINCT FROM OLD.answer_note
		AND NEW.proposed_starts_at IS NOT DISTINCT FROM OLD.proposed_starts_at
		AND NEW.proposed_ends_at IS NOT DISTINCT FROM OLD.proposed_ends_at;
	IF NEW.status = 'withdrawn' THEN
		IF NOT requester OR NOT same_answer THEN
			RAISE EXCEPTION 'Nur die anfragende Person zieht zurück' USING ERRCODE = '42501';
		END IF;
	ELSIF OLD.status = 'proposed' AND NEW.status = 'confirmed' THEN
		-- Vorschlag annehmen: nur die anfragende Person selbst, Termin wird der
		-- vorgeschlagene, der Vorschlag wird geleert, die Antwort bleibt
		IF NEW.requested_by IS DISTINCT FROM bestand_person_id()
			OR NEW.answer_note IS DISTINCT FROM OLD.answer_note
			OR NEW.proposed_starts_at IS NOT NULL OR NEW.proposed_ends_at IS NOT NULL
			OR NEW.starts_at IS DISTINCT FROM OLD.proposed_starts_at
			OR NEW.ends_at IS DISTINCT FROM OLD.proposed_ends_at THEN
			RAISE EXCEPTION 'Vorschlag nicht angenommen' USING ERRCODE = '42501';
		END IF;
		RETURN NEW;
	ELSE
		IF NOT answerer THEN
			RAISE EXCEPTION 'Nur Transport antwortet' USING ERRCODE = '42501';
		END IF;
		IF NOT (
			(OLD.status IN ('requested', 'confirmed', 'tentative') AND NEW.status IN ('confirmed', 'tentative', 'proposed', 'done'))
			OR (OLD.status = 'proposed' AND NEW.status IN ('proposed', 'done'))
		) THEN
			RAISE EXCEPTION 'Übergang nicht erlaubt' USING ERRCODE = '23514';
		END IF;
		IF NEW.status = 'proposed' AND NEW.proposed_starts_at IS NULL THEN
			RAISE EXCEPTION 'Vorschlag ohne Termin' USING ERRCODE = '23514';
		END IF;
		IF NEW.status <> 'proposed' AND (NEW.proposed_starts_at IS NOT NULL OR NEW.proposed_ends_at IS NOT NULL) THEN
			RAISE EXCEPTION 'Vorschlag nur beim Vorschlagen' USING ERRCODE = '23514';
		END IF;
	END IF;
	-- Termin selbst ändert sich nur beim Annehmen eines Vorschlags
	IF NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
		RAISE EXCEPTION 'Termin nicht änderbar' USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER transport_check BEFORE UPDATE ON transport
	FOR EACH ROW EXECUTE FUNCTION bestand_check_transport();--> statement-breakpoint

-- Verlauf schreibt nur dieser Trigger (die App-Rolle darf nicht einfügen):
-- jede Anfrage und jede Änderung von Status oder Vorschlag mit handelnder Person.
CREATE OR REPLACE FUNCTION bestand_transport_event() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
	k text;
	d jsonb := NULL;
BEGIN
	IF TG_OP = 'INSERT' THEN
		k := 'requested';
	ELSIF NEW.status IS NOT DISTINCT FROM OLD.status
		AND NEW.proposed_starts_at IS NOT DISTINCT FROM OLD.proposed_starts_at
		AND NEW.proposed_ends_at IS NOT DISTINCT FROM OLD.proposed_ends_at
		AND NEW.answer_note IS NOT DISTINCT FROM OLD.answer_note THEN
		RETURN NULL;
	ELSIF NEW.status = 'withdrawn' THEN
		k := 'withdrawn';
	ELSIF OLD.status = 'proposed' AND NEW.status = 'confirmed' THEN
		k := 'accepted';
	ELSE
		k := CASE NEW.status WHEN 'confirmed' THEN 'confirm' WHEN 'tentative' THEN 'tentative'
			WHEN 'proposed' THEN 'propose' WHEN 'done' THEN 'done' ELSE NEW.status::text END;
		IF NEW.status = 'proposed' THEN
			d := jsonb_build_object('start', NEW.proposed_starts_at, 'end', NEW.proposed_ends_at);
		END IF;
	END IF;
	INSERT INTO public.transport_event (area_id, transport_id, kind, status, details, person_id)
	VALUES (NEW.area_id, NEW.id, k, NEW.status, d, bestand_person_id());
	RETURN NULL;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_transport_event() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER transport_event_log AFTER INSERT OR UPDATE ON transport
	FOR EACH ROW EXECUTE FUNCTION bestand_transport_event();--> statement-breakpoint

-- Zeilen nur in derselben Transaktion wie die Anfrage (created_at = now());
-- Teil und Träger dürfen nicht ausgesondert bzw. ausgemustert sein.
-- Ändern nur „erledigt“ setzen, einmal, bei bestätigtem Transport (Etappe 3c).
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
		IF OLD.done_at IS NOT NULL OR NEW.done_at IS NULL
			OR NOT EXISTS (SELECT 1 FROM transport t WHERE t.id = NEW.transport_id AND t.status IN ('confirmed', 'tentative')) THEN
			RAISE EXCEPTION 'Zeile nicht änderbar' USING ERRCODE = '23514';
		END IF;
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER transport_line_check BEFORE INSERT OR UPDATE ON transport_line
	FOR EACH ROW EXECUTE FUNCTION bestand_check_transport_line();
