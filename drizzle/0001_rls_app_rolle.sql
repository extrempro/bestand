-- Eingeschränkte Rolle für die Anwendung (Spec Kap. 3, 12): Bereichstrennung
-- auch in der Datenbank. Das Passwort setzt die Anwendung beim Start aus
-- APP_DATABASE_PASSWORD (src/lib/server/db/migrate.ts).
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bestand_app') THEN
		CREATE ROLE bestand_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
	END IF;
END
$$;--> statement-breakpoint
-- Verbinden ausdrücklich erlauben: Der Betrieb entzieht PUBLIC das Recht CONNECT
DO $$
BEGIN
	EXECUTE format('GRANT CONNECT ON DATABASE %I TO bestand_app', current_database());
END
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO bestand_app;--> statement-breakpoint
-- Schema nur für den Besitzer beschreibbar
REVOKE CREATE ON SCHEMA public FROM PUBLIC;--> statement-breakpoint

-- Person der laufenden Transaktion (scoped() in db/index.ts).
-- Leere Einstellung = NULL, damit ohne Kontext nichts passt.
CREATE OR REPLACE FUNCTION bestand_person_id() RETURNS uuid LANGUAGE sql STABLE AS
	$$ SELECT nullif(current_setting('app.person_id', true), '')::uuid $$;--> statement-breakpoint

-- Rollen der Person im Bereich. SECURITY DEFINER: Die App-Rolle braucht so
-- keinen Zugriff auf person_area_role; search_path fest gegen Unterschieben.
CREATE OR REPLACE FUNCTION bestand_area_roles(a uuid) RETURNS area_role[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$
		SELECT coalesce(array_agg(r.role), '{}'::area_role[])
		FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		WHERE r.person_id = bestand_person_id() AND r.area_id = a
	$$;--> statement-breakpoint

-- Darf die Person im Bereich lesen (irgendeine Rolle) bzw. eine der Rollen?
-- Neue Tabellen mit area_id nutzen diese beiden Funktionen in ihren Richtlinien.
CREATE OR REPLACE FUNCTION bestand_may_read(a uuid) RETURNS boolean LANGUAGE sql STABLE AS
	$$ SELECT cardinality(bestand_area_roles(a)) > 0 $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION bestand_may(a uuid, roles area_role[]) RETURNS boolean
	LANGUAGE sql STABLE AS
	$$ SELECT bestand_area_roles(a) && roles $$;--> statement-breakpoint

REVOKE ALL ON FUNCTION bestand_area_roles(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_area_roles(uuid) TO bestand_app;--> statement-breakpoint

-- Kein Zugriff der App-Rolle auf person, local_credential, session,
-- area_role_mapping, person_area_role und audit_log: Das erledigt der
-- Besitzer mit Prüfung im Code.

-- Bereiche: nur die, in denen die Person eine Rolle hat; nur lesen
GRANT SELECT ON area TO bestand_app;--> statement-breakpoint
ALTER TABLE area ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY area_select ON area FOR SELECT TO bestand_app
	USING (active AND bestand_may_read(id));
