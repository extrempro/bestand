CREATE TYPE "public"."file_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."item_condition" AS ENUM('good', 'worn', 'repair', 'broken');--> statement-breakpoint
CREATE TYPE "public"."item_status" AS ENUM('stock', 'out', 'retired');--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"sha256" text,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"status" "file_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "file_sha" CHECK ("file"."sha256" is null or "file"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "file_mime" CHECK ("file"."mime" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "item_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"from_carrier_id" uuid,
	"from_slot_id" uuid,
	"to_carrier_id" uuid,
	"to_slot_id" uuid,
	"details" jsonb,
	"person_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_event_kind" CHECK ("item_event"."kind" in ('created', 'moved', 'status', 'edited', 'photo'))
);
--> statement-breakpoint
CREATE TABLE "item_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"item_type_id" uuid NOT NULL,
	"code" text NOT NULL,
	"search_key" text NOT NULL,
	"title" text NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"size" text,
	"condition" "item_condition" DEFAULT 'good' NOT NULL,
	"status" "item_status" DEFAULT 'stock' NOT NULL,
	"value_cents" integer,
	"origin_country" text,
	"weight_grams" integer,
	"tag_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"check_id" uuid,
	"carrier_id" uuid,
	"slot_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "item_one_place" CHECK ("item"."carrier_id" is null or "item"."slot_id" is null),
	CONSTRAINT "item_title_len" CHECK (char_length("item"."title") between 2 and 120),
	CONSTRAINT "item_value" CHECK ("item"."value_cents" is null or "item"."value_cents" between 0 and 100000000000),
	CONSTRAINT "item_weight" CHECK ("item"."weight_grams" is null or "item"."weight_grams" between 0 and 100000000),
	CONSTRAINT "item_country" CHECK ("item"."origin_country" is null or "item"."origin_country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "item_attributes" CHECK (jsonb_typeof("item"."attributes") = 'object' and octet_length("item"."attributes"::text) <= 16000),
	CONSTRAINT "item_tags" CHECK (cardinality("item"."tag_ids") <= 20)
);
--> statement-breakpoint
CREATE TABLE "stock_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"stock_item_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"delta" integer NOT NULL,
	"note" text,
	"person_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_event_delta" CHECK ("stock_event"."delta" <> 0 and "stock_event"."delta" between -1000000 and 1000000)
);
--> statement-breakpoint
CREATE TABLE "stock_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"item_type_id" uuid NOT NULL,
	"code" text NOT NULL,
	"search_key" text NOT NULL,
	"title" text NOT NULL,
	"unit" text DEFAULT 'Stück' NOT NULL,
	"min_qty" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_item_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "stock_item_title_len" CHECK (char_length("stock_item"."title") between 2 and 120),
	CONSTRAINT "stock_item_unit_len" CHECK (char_length("stock_item"."unit") between 1 and 20),
	CONSTRAINT "stock_item_min" CHECK ("stock_item"."min_qty" is null or "stock_item"."min_qty" between 0 and 1000000)
);
--> statement-breakpoint
CREATE TABLE "stock_level" (
	"area_id" uuid NOT NULL,
	"stock_item_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"qty" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "stock_level_stock_item_id_slot_id_pk" PRIMARY KEY("stock_item_id","slot_id"),
	CONSTRAINT "stock_level_qty" CHECK ("stock_level"."qty" between 0 and 1000000)
);
--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_from_carrier_fk" FOREIGN KEY ("from_carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_to_carrier_fk" FOREIGN KEY ("to_carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_from_slot_fk" FOREIGN KEY ("from_slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_event" ADD CONSTRAINT "item_event_to_slot_fk" FOREIGN KEY ("to_slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_photo" ADD CONSTRAINT "item_photo_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_photo" ADD CONSTRAINT "item_photo_file_fk" FOREIGN KEY ("file_id","area_id") REFERENCES "public"."file"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_type_fk" FOREIGN KEY ("item_type_id","area_id") REFERENCES "public"."item_type"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_carrier_fk" FOREIGN KEY ("carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_slot_fk" FOREIGN KEY ("slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_check_fk" FOREIGN KEY ("check_id","area_id") REFERENCES "public"."catalog_entry"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_event" ADD CONSTRAINT "stock_event_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_event" ADD CONSTRAINT "stock_event_item_fk" FOREIGN KEY ("stock_item_id","area_id") REFERENCES "public"."stock_item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_event" ADD CONSTRAINT "stock_event_slot_fk" FOREIGN KEY ("slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_item" ADD CONSTRAINT "stock_item_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_item" ADD CONSTRAINT "stock_item_type_fk" FOREIGN KEY ("item_type_id","area_id") REFERENCES "public"."item_type"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_level" ADD CONSTRAINT "stock_level_item_fk" FOREIGN KEY ("stock_item_id","area_id") REFERENCES "public"."stock_item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_level" ADD CONSTRAINT "stock_level_slot_fk" FOREIGN KEY ("slot_id","area_id") REFERENCES "public"."location"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_pending_idx" ON "file" USING btree ("status");--> statement-breakpoint
CREATE INDEX "item_event_item_idx" ON "item_event" USING btree ("item_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "item_photo_file_key" ON "item_photo" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "item_photo_item_idx" ON "item_photo" USING btree ("item_id","sort");--> statement-breakpoint
CREATE UNIQUE INDEX "item_code_key" ON "item" USING btree ("area_id","search_key");--> statement-breakpoint
CREATE INDEX "item_carrier_idx" ON "item" USING btree ("carrier_id");--> statement-breakpoint
CREATE INDEX "item_slot_idx" ON "item" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "item_type_idx" ON "item" USING btree ("item_type_id");--> statement-breakpoint
CREATE INDEX "stock_event_item_idx" ON "stock_event" USING btree ("stock_item_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_item_code_key" ON "stock_item" USING btree ("area_id","search_key");