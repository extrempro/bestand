ALTER TABLE "person_area_role" ADD COLUMN "granted_by" uuid;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD COLUMN "granted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD COLUMN "valid_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD CONSTRAINT "person_area_role_granted_by_person_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_area_role" ADD CONSTRAINT "person_area_role_app" CHECK ("person_area_role"."group_id" <> 'app' or "person_area_role"."granted_at" is not null);--> statement-breakpoint
-- Rollen mit Ablauf gelten nur bis valid_until (seit 0.60.0); der Worker räumt sie später auf
CREATE OR REPLACE FUNCTION bestand_area_roles(a uuid) RETURNS area_role[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(r.role), '{}'::area_role[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		JOIN public.area ar ON ar.id = r.area_id AND ar.active
		WHERE r.person_id = bestand_person_id() AND r.area_id = a
			AND (r.valid_until IS NULL OR r.valid_until > now())
	$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION bestand_read_areas() RETURNS uuid[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(DISTINCT r.area_id), '{}'::uuid[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		JOIN public.area ar ON ar.id = r.area_id AND ar.active
		WHERE r.person_id = bestand_person_id()
			AND (r.valid_until IS NULL OR r.valid_until > now())
	$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION bestand_any_role(roles area_role[] DEFAULT NULL) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT EXISTS (
			SELECT 1 FROM public.person_area_role r
			JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
			JOIN public.area ar ON ar.id = r.area_id AND ar.active
			WHERE r.person_id = bestand_person_id() AND (roles IS NULL OR r.role = ANY (roles))
				AND (r.valid_until IS NULL OR r.valid_until > now())
		)
	$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION bestand_has_area_role(who uuid, a uuid) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$ SELECT EXISTS (SELECT 1 FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		WHERE r.person_id = who AND r.area_id = a
			AND (r.valid_until IS NULL OR r.valid_until > now())) $$;
