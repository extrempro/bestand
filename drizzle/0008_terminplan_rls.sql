-- Projekte und Termine (Spec Kap. 6.5): für alle Bereiche gemeinsam.
-- Lesen: jede Person mit einer Rolle in einem aktiven Bereich.
-- Projekte von Hand anlegen, ändern, zusammenführen: Bereichsverwaltung irgendeines Bereichs.
-- Gelieferte Projekte und Termine schreibt nur der Worker (Besitzer-Verbindung).
-- app_setting und import_run: nur Besitzer-Verbindung (keine Rechte für bestand_app).

CREATE FUNCTION bestand_any_role(roles area_role[] DEFAULT NULL) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT EXISTS (
			SELECT 1 FROM public.person_area_role r
			JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
			JOIN public.area ar ON ar.id = r.area_id AND ar.active
			WHERE r.person_id = bestand_person_id() AND (roles IS NULL OR r.role = ANY (roles))
		)
	$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_any_role(area_role[]) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_any_role(area_role[]) TO bestand_app;--> statement-breakpoint

GRANT SELECT ON project, schedule_event TO bestand_app;--> statement-breakpoint
GRANT INSERT ON project TO bestand_app;--> statement-breakpoint
GRANT UPDATE (title, subtitle, category, ended, merged_into_id, updated_at) ON project TO bestand_app;--> statement-breakpoint

ALTER TABLE project ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY project_select ON project FOR SELECT TO bestand_app
	USING (bestand_any_role());--> statement-breakpoint
CREATE POLICY project_insert ON project FOR INSERT TO bestand_app
	WITH CHECK (bestand_any_role('{verwaltung}') AND source = 'manual' AND merged_into_id IS NULL);--> statement-breakpoint
-- nur Projekte von Hand ändern; Ziel einer Zusammenführung muss ein geliefertes Projekt sein
CREATE POLICY project_update ON project FOR UPDATE TO bestand_app
	USING (bestand_any_role('{verwaltung}') AND source = 'manual' AND merged_into_id IS NULL)
	WITH CHECK (bestand_any_role('{verwaltung}') AND source = 'manual');--> statement-breakpoint

ALTER TABLE schedule_event ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY schedule_event_select ON schedule_event FOR SELECT TO bestand_app
	USING (bestand_any_role());--> statement-breakpoint

-- Ziel einer Zusammenführung: ein geliefertes, nicht zusammengeführtes Projekt
CREATE FUNCTION bestand_check_merge() RETURNS trigger
	LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
	IF NEW.merged_into_id IS NOT NULL AND NEW.merged_into_id IS DISTINCT FROM OLD.merged_into_id THEN
		IF NOT EXISTS (SELECT 1 FROM project WHERE id = NEW.merged_into_id AND source = 'import') THEN
			RAISE EXCEPTION 'Ziel der Zusammenführung ungültig' USING ERRCODE = '23514';
		END IF;
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER project_merge_check BEFORE UPDATE OF merged_into_id ON project
	FOR EACH ROW EXECUTE FUNCTION bestand_check_merge();
