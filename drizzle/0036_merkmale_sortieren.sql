-- Merkmale sortieren (0.68.0): Die Reihenfolge darf die Bereichsverwaltung ändern
-- (Richtlinie attribute_def_update unverändert), gleichnamige Reihenfolge wie bisher.
GRANT UPDATE (sort) ON attribute_def TO bestand_app;--> statement-breakpoint
UPDATE attribute_def a SET sort = r.n
FROM (SELECT id, row_number() OVER (PARTITION BY area_id ORDER BY sort, name) AS n FROM attribute_def) r
WHERE r.id = a.id;
