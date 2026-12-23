-- Projekte an Teilen, Kürzel und Stichtag (Spec Kap. 6.1, 6.5; 0.69.0).
-- item_project: lesen alle Rollen außer Gast, ändern Bearbeiten und Bereichsverwaltung.
-- project_label: lesen wie Projekte, ändern die Bereichsverwaltung eines beliebigen Bereichs.

GRANT SELECT, INSERT, DELETE ON item_project TO bestand_app;--> statement-breakpoint
ALTER TABLE item_project ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_project_select ON item_project FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY item_project_insert ON item_project FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_project_delete ON item_project FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint

GRANT SELECT, INSERT ON project_label TO bestand_app;--> statement-breakpoint
GRANT UPDATE (short_code, starts_on, updated_at) ON project_label TO bestand_app;--> statement-breakpoint
ALTER TABLE project_label ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY project_label_select ON project_label FOR SELECT TO bestand_app
	USING (cardinality((SELECT bestand_see_areas())) > 0);--> statement-breakpoint
CREATE POLICY project_label_insert ON project_label FOR INSERT TO bestand_app
	WITH CHECK (bestand_any_role('{verwaltung}'));--> statement-breakpoint
CREATE POLICY project_label_update ON project_label FOR UPDATE TO bestand_app
	USING (bestand_any_role('{verwaltung}'))
	WITH CHECK (bestand_any_role('{verwaltung}'));--> statement-breakpoint

-- Zuordnung und Kürzel nur für Projekte, die nicht zusammengeführt sind. Die Sperre wartet auf eine
-- laufende Zusammenführung, sonst bliebe eine gleichzeitige Zuordnung am alten Projekt hängen.
-- SECURITY DEFINER: FOR SHARE braucht sonst das Recht, das Projekt zu ändern.
CREATE FUNCTION bestand_check_project_open() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	PERFORM 1 FROM public.project WHERE id = NEW.project_id AND merged_into_id IS NULL FOR SHARE;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'Projekt nicht verfügbar' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_check_project_open() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER item_project_open BEFORE INSERT ON item_project
	FOR EACH ROW EXECUTE FUNCTION bestand_check_project_open();--> statement-breakpoint
CREATE TRIGGER project_label_open BEFORE INSERT OR UPDATE ON project_label
	FOR EACH ROW EXECUTE FUNCTION bestand_check_project_open();--> statement-breakpoint

-- Zusammenführen: Zuordnungen aller Bereiche gehen auf das gelieferte Projekt über, auch aus
-- Bereichen, die die zusammenführende Person nicht sieht. Kürzel und Stichtag nur, wenn das
-- gelieferte noch keine hat. SECURITY DEFINER: läuft nur durch die erlaubte Änderung am Projekt.
CREATE FUNCTION bestand_move_merged() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
	l public.project_label;
BEGIN
	IF NEW.merged_into_id IS NULL OR NEW.merged_into_id IS NOT DISTINCT FROM OLD.merged_into_id THEN
		RETURN NULL;
	END IF;
	INSERT INTO public.item_project (item_id, project_id, area_id, created_at)
		SELECT item_id, NEW.merged_into_id, area_id, created_at FROM public.item_project
		WHERE project_id = NEW.id
		ON CONFLICT DO NOTHING;
	DELETE FROM public.item_project WHERE project_id = NEW.id;
	DELETE FROM public.project_label WHERE project_id = NEW.id RETURNING * INTO l;
	IF l.project_id IS NOT NULL THEN
		INSERT INTO public.project_label (project_id, short_code, starts_on)
			VALUES (NEW.merged_into_id, l.short_code, l.starts_on)
			ON CONFLICT (project_id) DO UPDATE SET
				short_code = coalesce(project_label.short_code, excluded.short_code),
				starts_on = coalesce(project_label.starts_on, excluded.starts_on),
				updated_at = now();
	END IF;
	RETURN NULL;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_move_merged() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER project_move_merged AFTER UPDATE OF merged_into_id ON project
	FOR EACH ROW EXECUTE FUNCTION bestand_move_merged();
