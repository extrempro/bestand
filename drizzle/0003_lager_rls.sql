-- Bereichstrennung für das Lagermodell (Spec Kap. 3, 6.2): lesen mit jeder Rolle
-- im Bereich, einrichten nur Bereichsverwaltung, ein- und auslagern mit den
-- Rollen der Tätigkeit „lagern“ (Bereichsverwaltung, Bearbeiten, Transport).

-- Nur die Rechte, die der Code braucht; Spalten, die sich nie ändern dürfen
-- (Bereich, Art des Lagerorts, übergeordneter Ort, Kennung), sind nicht änderbar.
GRANT SELECT, INSERT ON location, location_alias, carrier_type TO bestand_app;--> statement-breakpoint
GRANT UPDATE (label, search_key, slot_kind, capacity_halves, active) ON location TO bestand_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON slot_carrier_type TO bestand_app;--> statement-breakpoint
GRANT SELECT, INSERT ON carrier TO bestand_app;--> statement-breakpoint
GRANT UPDATE (slot_id, outside_note, ready) ON carrier TO bestand_app;--> statement-breakpoint
GRANT SELECT, INSERT ON carrier_movement TO bestand_app;--> statement-breakpoint

-- Abgeschaltete Bereiche: auch in der Datenbank keine Rechte mehr
CREATE OR REPLACE FUNCTION bestand_area_roles(a uuid) RETURNS area_role[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(r.role), '{}'::area_role[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		JOIN public.area ar ON ar.id = r.area_id AND ar.active
		WHERE r.person_id = bestand_person_id() AND r.area_id = a
	$$;--> statement-breakpoint
GRANT USAGE ON SEQUENCE carrier_movement_id_seq TO bestand_app;--> statement-breakpoint

ALTER TABLE location ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY location_select ON location FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY location_insert ON location FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY location_update ON location FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE location_alias ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY location_alias_select ON location_alias FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY location_alias_insert ON location_alias FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE carrier_type ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY carrier_type_select ON carrier_type FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY carrier_type_insert ON carrier_type FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

ALTER TABLE slot_carrier_type ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY slot_carrier_type_select ON slot_carrier_type FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id));--> statement-breakpoint
CREATE POLICY slot_carrier_type_write ON slot_carrier_type FOR ALL TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

-- Träger: anlegen nur Bereichsverwaltung; ändern nur Fach, Ort außerhalb und
-- „bereit“ (Spaltenrechte oben), mit den Rollen der Tätigkeit „lagern“.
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
