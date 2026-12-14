CREATE TYPE "public"."location_kind" AS ENUM('block', 'surface', 'slot');--> statement-breakpoint
CREATE TYPE "public"."slot_kind" AS ENUM('carrier', 'parts', 'mixed', 'stock', 'locked');--> statement-breakpoint
CREATE TABLE "carrier_movement" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"carrier_id" uuid NOT NULL,
	"from_slot_id" uuid,
	"to_slot_id" uuid,
	"note" text,
	"person_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "carrier_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size_halves" integer NOT NULL,
	"outer_dims" text,
	"inner_dims" text,
	"max_load_kg" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carrier_type_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "carrier_type_size" CHECK ("carrier_type"."size_halves" between 1 and 8)
);
--> statement-breakpoint
CREATE TABLE "carrier" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"code" text NOT NULL,
	"search_key" text NOT NULL,
	"carrier_type_id" uuid NOT NULL,
	"slot_id" uuid,
	"outside_note" text,
	"ready" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carrier_id_area_key" UNIQUE("id","area_id")
);
--> statement-breakpoint
CREATE TABLE "location_alias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"label" text NOT NULL,
	"search_key" text NOT NULL,
	"valid_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"kind" "location_kind" NOT NULL,
	"parent_id" uuid,
	"label" text NOT NULL,
	"search_key" text NOT NULL,
	"site" text,
	"scheme" jsonb,
	"row" integer,
	"level" integer,
	"place" integer,
	"capacity_halves" integer,
	"slot_kind" "slot_kind",
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "location_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "location_slot_fields" CHECK (("location"."kind" = 'slot') = ("location"."parent_id" is not null and "location"."capacity_halves" is not null and "location"."slot_kind" is not null)),
	CONSTRAINT "location_capacity" CHECK ("location"."capacity_halves" is null or "location"."capacity_halves" between 1 and 8)
);
--> statement-breakpoint
CREATE TABLE "slot_carrier_type" (
	"area_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"carrier_type_id" uuid NOT NULL,
	CONSTRAINT "slot_carrier_type_slot_id_carrier_type_id_pk" PRIMARY KEY("slot_id","carrier_type_id")
);
--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD CONSTRAINT "carrier_movement_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD CONSTRAINT "carrier_movement_carrier_fk" FOREIGN KEY ("carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD CONSTRAINT "carrier_movement_from_fk" FOREIGN KEY ("from_slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD CONSTRAINT "carrier_movement_to_fk" FOREIGN KEY ("to_slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier_type" ADD CONSTRAINT "carrier_type_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier" ADD CONSTRAINT "carrier_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier" ADD CONSTRAINT "carrier_type_fk" FOREIGN KEY ("carrier_type_id","area_id") REFERENCES "public"."carrier_type"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier" ADD CONSTRAINT "carrier_slot_fk" FOREIGN KEY ("slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_alias" ADD CONSTRAINT "location_alias_location_fk" FOREIGN KEY ("location_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location" ADD CONSTRAINT "location_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location" ADD CONSTRAINT "location_parent_fk" FOREIGN KEY ("parent_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_carrier_type" ADD CONSTRAINT "slot_carrier_type_slot_fk" FOREIGN KEY ("slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_carrier_type" ADD CONSTRAINT "slot_carrier_type_type_fk" FOREIGN KEY ("carrier_type_id","area_id") REFERENCES "public"."carrier_type"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "carrier_movement_carrier_idx" ON "carrier_movement" USING btree ("carrier_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "carrier_type_name_key" ON "carrier_type" USING btree ("area_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "carrier_code_key" ON "carrier" USING btree ("area_id","search_key");--> statement-breakpoint
CREATE INDEX "carrier_slot_idx" ON "carrier" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "location_alias_search_idx" ON "location_alias" USING btree ("area_id","search_key");--> statement-breakpoint
CREATE INDEX "location_area_search_idx" ON "location" USING btree ("area_id","search_key");--> statement-breakpoint
CREATE UNIQUE INDEX "location_slot_search_key" ON "location" USING btree ("area_id","search_key") WHERE "location"."kind" = 'slot';--> statement-breakpoint
CREATE INDEX "location_parent_idx" ON "location" USING btree ("parent_id","sort");