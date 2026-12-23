CREATE TABLE "item_project" (
	"item_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_project_item_id_project_id_pk" PRIMARY KEY("item_id","project_id")
);
--> statement-breakpoint
CREATE TABLE "project_label" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"short_code" text,
	"starts_on" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_label_code" CHECK ("project_label"."short_code" is null or "project_label"."short_code" ~ '^[A-ZÄÖÜ0-9]{1,8}$')
);
--> statement-breakpoint
ALTER TABLE "item_project" ADD CONSTRAINT "item_project_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_project" ADD CONSTRAINT "item_project_item_fk" FOREIGN KEY ("item_id","area_id") REFERENCES "public"."item"("id","area_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_label" ADD CONSTRAINT "project_label_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_project_project_idx" ON "item_project" USING btree ("project_id","area_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_label_code_key" ON "project_label" USING btree ("short_code");