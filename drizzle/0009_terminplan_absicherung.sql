-- Nachprüfung 1c: Projekte von Hand nur mit Ausgangswerten anlegen
-- (INSERT bleibt für die ganze Tabelle, weil Drizzle alle Spalten nennt).
DROP POLICY project_insert ON project;--> statement-breakpoint
CREATE POLICY project_insert ON project FOR INSERT TO bestand_app
	WITH CHECK (
		bestand_any_role('{verwaltung}') AND source = 'manual' AND merged_into_id IS NULL
		AND NOT ended AND last_seen_at IS NULL AND external_key IS NULL
	);
