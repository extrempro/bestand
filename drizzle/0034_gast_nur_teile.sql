-- Gäste lesen nur Einzelteile (seit 0.66.0): keine Lagerorte, Träger, Mengenartikel,
-- Transporte, Änderungsscheine, Projekte und keinen Verlauf – auch nicht über die Datenbank.
-- Bereiche, in denen die Person eine andere Rolle als „gast“ hat (Gäste haben nur „gast“).
CREATE OR REPLACE FUNCTION bestand_see_areas() RETURNS uuid[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(DISTINCT r.area_id), '{}'::uuid[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		JOIN public.area ar ON ar.id = r.area_id AND ar.active
		WHERE r.person_id = bestand_person_id()
			AND r.role::text <> 'gast'
			AND (r.valid_until IS NULL OR r.valid_until > now())
	$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_see_areas() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_see_areas() TO bestand_app;--> statement-breakpoint
ALTER POLICY carrier_select ON carrier USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY carrier_movement_select ON carrier_movement USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY carrier_type_select ON carrier_type USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY item_event_select ON item_event USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY location_select ON location USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY location_alias_select ON location_alias USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY repair_event_select ON repair_event USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY repair_order_select ON repair_order USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY slot_carrier_type_select ON slot_carrier_type USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_event_select ON stock_event USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_item_select ON stock_item USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_level_select ON stock_level USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_select ON transport USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_event_select ON transport_event USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_line_select ON transport_line USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
-- Orte außerhalb (Katalog „place“) nur ohne Gast; Dateien für Gäste nur als Foto eines Teils
ALTER POLICY catalog_entry_select ON catalog_entry USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]) AND (catalog::text <> 'place' OR area_id = ANY ((SELECT bestand_see_areas())::uuid[])));--> statement-breakpoint
ALTER POLICY file_select ON file USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]) OR (area_id = ANY ((SELECT bestand_read_areas())::uuid[]) AND EXISTS (SELECT 1 FROM item_photo p WHERE p.file_id = file.id)));--> statement-breakpoint
-- Projekte: eine Rolle außer „gast“ in irgendeinem Bereich (Enum-Werte als Text, siehe 0033)
ALTER POLICY project_select ON project USING (cardinality((SELECT bestand_see_areas())) > 0);--> statement-breakpoint
ALTER POLICY schedule_event_select ON schedule_event USING (cardinality((SELECT bestand_see_areas())) > 0);
