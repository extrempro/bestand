ALTER TABLE "person" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "entra_missing_since" timestamp with time zone;--> statement-breakpoint
-- Schon gesperrte Personen: Beginn der Löschfrist aus dem Protokoll, sonst ab jetzt.
UPDATE "person" p SET "disabled_at" = coalesce(
	(SELECT max(l."at") FROM "audit_log" l WHERE l."entity_type" = 'person' AND l."entity_id" = p."id"::text
		AND l."action" IN ('person.disabled', 'emergency_access.disabled')),
	now()
) WHERE p."status" = 'disabled';--> statement-breakpoint
-- Wie 0014, aber ohne Namen (nach der Löschfrist auch bei offenen Transporten) gilt niemand als
-- anfragende Person; der Vergleich mit NULL ließ das Zurückziehen sonst für alle zu.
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
	requester := coalesce(NEW.requested_by = bestand_person_id(), false) OR bestand_may(NEW.area_id, '{verwaltung}');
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
END $$;
