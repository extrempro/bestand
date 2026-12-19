-- Bereichstrennung beim Lesen (seit 0.49.0): Die Lese-Richtlinien fragen die lesbaren Bereiche
-- einmal je Abfrage ab (InitPlan) statt je Zeile. Gleiche Regel wie bestand_may_read(area_id):
-- Bereich aktiv, Person aktiv, mindestens eine Rolle im Bereich. Richtlinien mit
-- Zusatzbedingungen (area, watchlist, watchlist_entry) und alle Schreib-Richtlinien bleiben.
CREATE OR REPLACE FUNCTION bestand_read_areas() RETURNS uuid[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(DISTINCT r.area_id), '{}'::uuid[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		JOIN public.area ar ON ar.id = r.area_id AND ar.active
		WHERE r.person_id = bestand_person_id()
	$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_read_areas() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_read_areas() TO bestand_app;--> statement-breakpoint
ALTER POLICY area_document_select ON area_document USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY attribute_def_select ON attribute_def USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY carrier_select ON carrier USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY carrier_movement_select ON carrier_movement USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY carrier_type_select ON carrier_type USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY catalog_entry_select ON catalog_entry USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY file_select ON file USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY item_select ON item USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY item_event_select ON item_event USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY item_photo_select ON item_photo USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY item_type_select ON item_type USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY location_select ON location USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY location_alias_select ON location_alias USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY repair_event_select ON repair_event USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY repair_order_select ON repair_order USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY slot_carrier_type_select ON slot_carrier_type USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_event_select ON stock_event USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_item_select ON stock_item USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY stock_level_select ON stock_level USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_select ON transport USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_event_select ON transport_event USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));--> statement-breakpoint
ALTER POLICY transport_line_select ON transport_line USING (area_id = ANY ((SELECT bestand_read_areas())::uuid[]));
