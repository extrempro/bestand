-- Bereichseinstellungen (Spec Kap. 8): lesen mit jeder Rolle im Bereich,
-- anlegen und ändern nur Bereichsverwaltung. Nie löschen (nur ausblenden).

GRANT SELECT, INSERT ON catalog_entry, item_type, attribute_def TO bestand_app;--> statement-breakpoint
GRANT UPDATE (label, sort, active) ON catalog_entry TO bestand_app;--> statement-breakpoint
-- next_number wird ab Etappe 2 beim Erfassen hochgezählt (eigene Freigabe dann)
GRANT UPDATE (name, size_kind, code_separator, code_digits, active) ON item_type TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name, choices, required, sort, active) ON attribute_def TO bestand_app;--> statement-breakpoint
-- Ort außerhalb beim Auslagern
GRANT UPDATE (outside_place_id) ON carrier TO bestand_app;--> statement-breakpoint

ALTER TABLE catalog_entry ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY catalog_entry_select ON catalog_entry FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY catalog_entry_insert ON catalog_entry FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY catalog_entry_update ON catalog_entry FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE item_type ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_type_select ON item_type FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY item_type_insert ON item_type FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY item_type_update ON item_type FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE attribute_def ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY attribute_def_select ON attribute_def FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY attribute_def_insert ON attribute_def FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY attribute_def_update ON attribute_def FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));
