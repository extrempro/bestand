-- Zusammenstellungen (Spec Kap. 6.1; 0.71.0): lesen alle Rollen außer Gast,
-- pflegen Bearbeiten und Bereichsverwaltung.
GRANT SELECT, INSERT, DELETE ON item_group, item_group_member TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name) ON item_group TO bestand_app;--> statement-breakpoint
GRANT UPDATE (position) ON item_group_member TO bestand_app;--> statement-breakpoint
ALTER TABLE item_group ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_group_select ON item_group FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY item_group_insert ON item_group FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_group_update ON item_group FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_group_delete ON item_group FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
ALTER TABLE item_group_member ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY item_group_member_select ON item_group_member FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY item_group_member_insert ON item_group_member FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_group_member_update ON item_group_member FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}'));--> statement-breakpoint
CREATE POLICY item_group_member_delete ON item_group_member FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten}'));
