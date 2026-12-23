CREATE TABLE "item_group_member" (
	"item_id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_group_id_area_key" UNIQUE("id","area_id"),
	CONSTRAINT "item_group_name_len" CHECK (char_length("item_group"."name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "item_group_member" ADD CONSTRAINT "item_group_member_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_group_member" ADD CONSTRAINT "item_group_member_group_fk" FOREIGN KEY ("group_id","area_id") REFERENCES "public"."item_group"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_group" ADD CONSTRAINT "item_group_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_group_member_group_idx" ON "item_group_member" USING btree ("group_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "item_group_name_key" ON "item_group" USING btree ("area_id",lower("name"));