CREATE TYPE "public"."transport_status" AS ENUM('requested', 'confirmed', 'tentative', 'proposed', 'done', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."transport_target" AS ENUM('place', 'store');--> statement-breakpoint
CREATE TABLE "notification" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"area_id" uuid,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"link" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notification_label_len" CHECK (char_length("notification"."label") between 1 and 80),
	CONSTRAINT "notification_link" CHECK ("notification"."link" ~ '^/[a-z0-9/_-]{0,200}$')
);
--> statement-breakpoint
CREATE TABLE "transport_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"transport_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" "transport_status" NOT NULL,
	"details" jsonb,
	"person_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transport_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"transport_id" uuid NOT NULL,
	"carrier_id" uuid,
	"item_id" uuid,
	"from_label" text,
	"done_at" timestamp with time zone,
	CONSTRAINT "transport_line_one" CHECK (("transport_line"."carrier_id" is null) <> ("transport_line"."item_id" is null))
);
--> statement-breakpoint
CREATE TABLE "transport" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"status" "transport_status" DEFAULT 'requested' NOT NULL,
	"target" "transport_target" NOT NULL,
	"target_place_id" uuid,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"proposed_starts_at" timestamp with time zone,
	"proposed_ends_at" timestamp with time zone,
	"project_id" uuid,
	"note" text,
	"answer_note" text,
	"requested_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transport_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "transport_number_pos" CHECK ("transport"."number" > 0),
	CONSTRAINT "transport_target_place" CHECK (("transport"."target" = 'place') = ("transport"."target_place_id" is not null)),
	CONSTRAINT "transport_range" CHECK ("transport"."ends_at" is null or "transport"."ends_at" > "transport"."starts_at"),
	CONSTRAINT "transport_proposed_range" CHECK ("transport"."proposed_ends_at" is null or ("transport"."proposed_starts_at" is not null and "transport"."proposed_ends_at" > "transport"."proposed_starts_at")),
	CONSTRAINT "transport_note_len" CHECK (char_length("transport"."note") <= 500),
	CONSTRAINT "transport_answer_len" CHECK (char_length("transport"."answer_note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_event" ADD CONSTRAINT "transport_event_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_event" ADD CONSTRAINT "transport_event_transport_fk" FOREIGN KEY ("transport_id","area_id") REFERENCES "public"."transport"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_line" ADD CONSTRAINT "transport_line_transport_fk" FOREIGN KEY ("transport_id","area_id") REFERENCES "public"."transport"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_line" ADD CONSTRAINT "transport_line_carrier_fk" FOREIGN KEY ("carrier_id","area_id") REFERENCES "public"."carrier"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_line" ADD CONSTRAINT "transport_line_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport" ADD CONSTRAINT "transport_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport" ADD CONSTRAINT "transport_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport" ADD CONSTRAINT "transport_requested_by_person_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport" ADD CONSTRAINT "transport_place_fk" FOREIGN KEY ("target_place_id","area_id") REFERENCES "public"."catalog_entry"("id","area_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_person_idx" ON "notification" USING btree ("person_id","created_at");--> statement-breakpoint
CREATE INDEX "transport_event_transport_idx" ON "transport_event" USING btree ("transport_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_line_carrier_key" ON "transport_line" USING btree ("transport_id","carrier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_line_item_key" ON "transport_line" USING btree ("transport_id","item_id");--> statement-breakpoint
CREATE INDEX "transport_line_transport_idx" ON "transport_line" USING btree ("transport_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_number_key" ON "transport" USING btree ("area_id","number");--> statement-breakpoint
CREATE INDEX "transport_starts_idx" ON "transport" USING btree ("area_id","starts_at");