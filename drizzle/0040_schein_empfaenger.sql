CREATE TABLE "repair_order_recipient" (
	"repair_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	CONSTRAINT "repair_order_recipient_repair_id_recipient_id_pk" PRIMARY KEY("repair_id","recipient_id")
);
--> statement-breakpoint
CREATE TABLE "repair_recipient" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"person_id" uuid,
	"label" text,
	"address" text,
	"preselected" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_recipient_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "repair_recipient_kind" CHECK (("repair_recipient"."person_id" is not null and "repair_recipient"."label" is null and "repair_recipient"."address" is null) or ("repair_recipient"."person_id" is null and "repair_recipient"."label" is not null and "repair_recipient"."address" is not null and char_length("repair_recipient"."label") between 1 and 60 and char_length("repair_recipient"."address") between 3 and 254))
);
--> statement-breakpoint
ALTER TABLE "repair_order" ADD COLUMN "due_on" date;--> statement-breakpoint
ALTER TABLE "repair_order_recipient" ADD CONSTRAINT "repair_order_recipient_repair_fk" FOREIGN KEY ("repair_id","area_id") REFERENCES "public"."repair_order"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_order_recipient" ADD CONSTRAINT "repair_order_recipient_recipient_fk" FOREIGN KEY ("recipient_id","area_id") REFERENCES "public"."repair_recipient"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_recipient" ADD CONSTRAINT "repair_recipient_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_recipient" ADD CONSTRAINT "repair_recipient_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repair_order_recipient_idx" ON "repair_order_recipient" USING btree ("recipient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repair_recipient_person_key" ON "repair_recipient" USING btree ("area_id","person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repair_recipient_address_key" ON "repair_recipient" USING btree ("area_id","address");--> statement-breakpoint
ALTER TABLE "repair_order" ADD CONSTRAINT "repair_order_due" CHECK ("repair_order"."due_on" between '2000-01-01' and '2199-12-31');