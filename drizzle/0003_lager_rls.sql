-- Bereichstrennung für das Lagermodell (Spec Kap. 3, 6.2): lesen mit jeder Rolle
-- im Bereich, einrichten nur Bereichsverwaltung, ein- und auslagern mit den
-- Rollen der Tätigkeit „lagern“ (Bereichsverwaltung, Bearbeiten, Transport).

GRANT SELECT, INSERT, UPDATE, DELETE ON location, location_alias, carrier_type, slot_carrier_type TO bestand_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON carrier TO bestand_app;--> statement-breakpoint
GRANT SELECT, INSERT ON carrier_movement TO bestand_app;--> statement-breakpoint
GRANT USAGE ON SEQUENCE carrier_movement_id_seq TO bestand_app;--> statement-breakpoint

ALTER TABLE location ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY location_select ON location FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY location_insert ON location FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY location_update ON location FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY location_delete ON location FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE location_alias ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY location_alias_select ON location_alias FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY location_alias_write ON location_alias FOR ALL TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE carrier_type ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY carrier_type_select ON carrier_type FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY carrier_type_write ON carrier_type FOR ALL TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE slot_carrier_type ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY slot_carrier_type_select ON slot_carrier_type FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY slot_carrier_type_write ON slot_carrier_type FOR ALL TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

-- Träger: anlegen nur Bereichsverwaltung; ändern (Fach, außerhalb, bereit) auch
-- mit „lagern“. Welche Spalten wer ändert, prüft zusätzlich der Code.
ALTER TABLE carrier ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY carrier_select ON carrier FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY carrier_insert ON carrier FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY carrier_update ON carrier FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten,transport}'));--> statement-breakpoint

-- Verlauf: nur lesen und neu schreiben, nie ändern oder löschen
ALTER TABLE carrier_movement ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY carrier_movement_select ON carrier_movement FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY carrier_movement_insert ON carrier_movement FOR INSERT TO bestand_app
	WITH CHECK (
		bestand_may(area_id, '{verwaltung,bearbeiten,transport}')
		AND person_id = bestand_person_id()
	);
