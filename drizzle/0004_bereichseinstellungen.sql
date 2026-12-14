CREATE TYPE "public"."attribute_type" AS ENUM('select', 'number', 'text', 'color', 'measure', 'bool');--> statement-breakpoint
CREATE TYPE "public"."catalog" AS ENUM('tag', 'check', 'place');--> statement-breakpoint
CREATE TYPE "public"."size_kind" AS ENUM('none', 'clothing', 'head', 'shoe');--> statement-breakpoint
CREATE TABLE "attribute_def" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "attribute_type" NOT NULL,
	"choices" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"catalog" "catalog" NOT NULL,
	"label" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_entry_id_area_key" UNIQUE("id","area_id")
);
--> statement-breakpoint
CREATE TABLE "item_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size_kind" "size_kind" DEFAULT 'none' NOT NULL,
	"code_prefix" text NOT NULL,
	"code_separator" text DEFAULT '-' NOT NULL,
	"code_digits" integer DEFAULT 4 NOT NULL,
	"next_number" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_type_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "item_type_prefix" CHECK ("item_type"."code_prefix" ~ '^[A-Z]{1,4}$'),
	CONSTRAINT "item_type_separator" CHECK ("item_type"."code_separator" in ('', '-')),
	CONSTRAINT "item_type_digits" CHECK ("item_type"."code_digits" between 3 and 6),
	CONSTRAINT "item_type_next" CHECK ("item_type"."next_number" >= 1)
);
--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD COLUMN "to_place_id" uuid;--> statement-breakpoint
ALTER TABLE "carrier" ADD COLUMN "outside_place_id" uuid;--> statement-breakpoint
ALTER TABLE "attribute_def" ADD CONSTRAINT "attribute_def_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_entry" ADD CONSTRAINT "catalog_entry_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_type" ADD CONSTRAINT "item_type_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attribute_def_name_key" ON "attribute_def" USING btree ("area_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_entry_label_key" ON "catalog_entry" USING btree ("area_id","catalog",lower("label"));--> statement-breakpoint
CREATE UNIQUE INDEX "item_type_name_key" ON "item_type" USING btree ("area_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "item_type_prefix_key" ON "item_type" USING btree ("area_id","code_prefix");--> statement-breakpoint
ALTER TABLE "carrier_movement" ADD CONSTRAINT "carrier_movement_place_fk" FOREIGN KEY ("to_place_id","area_id") REFERENCES "public"."catalog_entry"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carrier" ADD CONSTRAINT "carrier_place_fk" FOREIGN KEY ("outside_place_id","area_id") REFERENCES "public"."catalog_entry"("id","area_id") ON DELETE no action ON UPDATE no action;