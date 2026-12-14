CREATE TYPE "public"."project_source" AS ENUM('import', 'manual');--> statement-breakpoint
CREATE TABLE "app_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "import_run" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean DEFAULT false NOT NULL,
	"applied" boolean DEFAULT false NOT NULL,
	"projects" integer,
	"events" integer,
	"skipped_projects" integer,
	"skipped_events" integer,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "project_source" NOT NULL,
	"external_key" text,
	"title" text NOT NULL,
	"subtitle" text,
	"category" text,
	"ended" boolean DEFAULT false NOT NULL,
	"merged_into_id" uuid,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_source_key" CHECK (("project"."source" = 'import') = ("project"."external_key" is not null)),
	CONSTRAINT "project_title_len" CHECK (char_length("project"."title") between 1 and 120),
	CONSTRAINT "project_merge_manual" CHECK ("project"."merged_into_id" is null or "project"."source" = 'manual')
);
--> statement-breakpoint
CREATE TABLE "schedule_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"external_key" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"location" text,
	"kind" text
);
--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_merged_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_event" ADD CONSTRAINT "schedule_event_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_run_started_idx" ON "import_run" USING btree ("started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "project_external_key" ON "project" USING btree ("external_key");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_event_key" ON "schedule_event" USING btree ("project_id","external_key");--> statement-breakpoint
CREATE INDEX "schedule_event_start_idx" ON "schedule_event" USING btree ("starts_at");