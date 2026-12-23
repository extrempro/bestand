-- Empfänger von Änderungsscheinen (Spec Kap. 6.8; 0.70.0).
-- repair_recipient: lesen alle Rollen außer Gast, pflegen nur die Bereichsverwaltung.
-- repair_order_recipient: lesen wie oben, schreiben nur beim Anlegen (Bearbeiten, Bereichsverwaltung),
-- in derselben Transaktion (created_at = now()); ändern und einzeln löschen kann die App nicht.
GRANT SELECT, INSERT, DELETE ON repair_recipient TO bestand_app;--> statement-breakpoint
GRANT UPDATE (preselected) ON repair_recipient TO bestand_app;--> statement-breakpoint
ALTER TABLE repair_recipient ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY repair_recipient_select ON repair_recipient FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY repair_recipient_insert ON repair_recipient FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY repair_recipient_update ON repair_recipient FOR UPDATE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'))
	WITH CHECK (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint
CREATE POLICY repair_recipient_delete ON repair_recipient FOR DELETE TO bestand_app
	USING (bestand_may(area_id, '{verwaltung}'));--> statement-breakpoint

GRANT SELECT, INSERT ON repair_order_recipient TO bestand_app;--> statement-breakpoint
ALTER TABLE repair_order_recipient ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY repair_order_recipient_select ON repair_order_recipient FOR SELECT TO bestand_app
	USING (area_id = ANY ((SELECT bestand_see_areas())::uuid[]));--> statement-breakpoint
CREATE POLICY repair_order_recipient_insert ON repair_order_recipient FOR INSERT TO bestand_app
	WITH CHECK (bestand_may(area_id, '{verwaltung,bearbeiten}') AND EXISTS (
		SELECT 1 FROM repair_order r WHERE r.id = repair_id AND r.created_by = bestand_person_id()
			AND r.created_at = now()));--> statement-breakpoint

-- Das bisherige Postfach der Werkstatt wird der erste Empfänger, vorausgewählt wie bisher.
-- Die Adresse zieht um: die alte Spalte area_document.workshop_mail wird danach geleert und nicht mehr
-- gelesen, damit eine entfernte Adresse nirgends stehen bleibt.
INSERT INTO repair_recipient (area_id, label, address, preselected)
	SELECT area_id, 'Werkstatt', workshop_mail, true FROM area_document
	WHERE char_length(workshop_mail) BETWEEN 3 AND 254;--> statement-breakpoint
UPDATE area_document d SET workshop_mail = '' WHERE EXISTS (
	SELECT 1 FROM repair_recipient r WHERE r.area_id = d.area_id AND r.address = d.workshop_mail);
