CREATE TABLE "watchlist_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"watchlist_id" uuid NOT NULL,
	"item_id" uuid,
	"carrier_id" uuid,
	"stock_item_id" uuid,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_entry_one" CHECK (num_nonnulls("watchlist_entry"."item_id", "watchlist_entry"."carrier_id", "watchlist_entry"."stock_item_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "watchlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "watchlist_name_len" CHECK (char_length("watchlist"."name") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "watchlist_entry" ADD CONSTRAINT "watchlist_entry_list_fk" FOREIGN KEY ("watchlist_id","area_id") REFERENCES "public"."watchlist"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_entry" ADD CONSTRAINT "watchlist_entry_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_entry" ADD CONSTRAINT "watchlist_entry_carrier_fk" FOREIGN KEY ("carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_entry" ADD CONSTRAINT "watchlist_entry_stock_fk" FOREIGN KEY ("stock_item_id","area_id") REFERENCES "public"."stock_item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_owner_id_person_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_entry_item_key" ON "watchlist_entry" USING btree ("watchlist_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_entry_carrier_key" ON "watchlist_entry" USING btree ("watchlist_id","carrier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_entry_stock_key" ON "watchlist_entry" USING btree ("watchlist_id","stock_item_id");--> statement-breakpoint
CREATE INDEX "watchlist_entry_list_idx" ON "watchlist_entry" USING btree ("watchlist_id");--> statement-breakpoint
CREATE INDEX "watchlist_owner_idx" ON "watchlist" USING btree ("owner_id","area_id");--> statement-breakpoint
-- Merklisten (Etappe 4b): eigene Listen jede Rolle des Bereichs; geteilte sieht
-- jede Rolle des Bereichs; ändern, Einträge und Löschen nur die Besitzerin.
GRANT SELECT, INSERT, DELETE ON watchlist, watchlist_entry TO bestand_app;--> statement-breakpoint
GRANT UPDATE (name, shared, updated_at) ON watchlist TO bestand_app;--> statement-breakpoint
-- Geteilte Listen anderer nur, solange die Besitzerin aktiv ist und eine Rolle im
-- Bereich hat (SECURITY DEFINER: die App-Rolle liest person_area_role nicht).
CREATE FUNCTION bestand_has_area_role(who uuid, a uuid) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
	$$ SELECT EXISTS (SELECT 1 FROM public.person_area_role r
		JOIN public.person p ON p.id = r.person_id AND p.status = 'active'
		WHERE r.person_id = who AND r.area_id = a) $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_has_area_role(uuid, uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bestand_has_area_role(uuid, uuid) TO bestand_app;--> statement-breakpoint
ALTER TABLE watchlist ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY watchlist_select ON watchlist FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id) AND (owner_id = bestand_person_id()
		OR (shared AND bestand_has_area_role(owner_id, area_id))));--> statement-breakpoint
CREATE POLICY watchlist_insert ON watchlist FOR INSERT TO bestand_app
	WITH CHECK (bestand_may_read(area_id) AND owner_id = bestand_person_id());--> statement-breakpoint
CREATE POLICY watchlist_update ON watchlist FOR UPDATE TO bestand_app
	USING (bestand_may_read(area_id) AND owner_id = bestand_person_id())
	WITH CHECK (bestand_may_read(area_id) AND owner_id = bestand_person_id());--> statement-breakpoint
CREATE POLICY watchlist_delete ON watchlist FOR DELETE TO bestand_app
	USING (owner_id = bestand_person_id());--> statement-breakpoint
ALTER TABLE watchlist_entry ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY watchlist_entry_select ON watchlist_entry FOR SELECT TO bestand_app
	USING (bestand_may_read(area_id) AND EXISTS (SELECT 1 FROM watchlist w WHERE w.id = watchlist_id));--> statement-breakpoint
CREATE POLICY watchlist_entry_insert ON watchlist_entry FOR INSERT TO bestand_app
	WITH CHECK (bestand_may_read(area_id) AND EXISTS (
		SELECT 1 FROM watchlist w WHERE w.id = watchlist_id AND w.owner_id = bestand_person_id()));--> statement-breakpoint
CREATE POLICY watchlist_entry_delete ON watchlist_entry FOR DELETE TO bestand_app
	USING (EXISTS (SELECT 1 FROM watchlist w WHERE w.id = watchlist_id AND w.owner_id = bestand_person_id()));--> statement-breakpoint
-- Grenzen auch bei gleichzeitigen Anfragen: 50 Listen je Person und Bereich, 500 Einträge je Liste
CREATE FUNCTION bestand_check_watchlist() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtextextended('watchlist:' || NEW.owner_id::text || NEW.area_id::text, 17));
	IF (SELECT count(*) FROM public.watchlist WHERE owner_id = NEW.owner_id AND area_id = NEW.area_id) >= 50 THEN
		RAISE EXCEPTION 'Höchstens 50 Merklisten' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_check_watchlist() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER watchlist_count BEFORE INSERT ON watchlist
	FOR EACH ROW EXECUTE FUNCTION bestand_check_watchlist();--> statement-breakpoint
CREATE FUNCTION bestand_check_watchlist_entry() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtextextended('watchlist_entry:' || NEW.watchlist_id::text, 17));
	IF (SELECT count(*) FROM public.watchlist_entry WHERE watchlist_id = NEW.watchlist_id) >= 500 THEN
		RAISE EXCEPTION 'Höchstens 500 Einträge' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION bestand_check_watchlist_entry() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER watchlist_entry_count BEFORE INSERT ON watchlist_entry
	FOR EACH ROW EXECUTE FUNCTION bestand_check_watchlist_entry();
