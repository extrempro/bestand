ALTER TABLE "person" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "entra_missing_since" timestamp with time zone;--> statement-breakpoint
-- Schon gesperrte Personen: Beginn der Löschfrist aus dem Protokoll, sonst ab jetzt.
UPDATE "person" p SET "disabled_at" = coalesce(
	(SELECT max(l."at") FROM "audit_log" l WHERE l."entity_type" = 'person' AND l."entity_id" = p."id"::text
		AND l."action" IN ('person.disabled', 'emergency_access.disabled')),
	now()
) WHERE p."status" = 'disabled';
