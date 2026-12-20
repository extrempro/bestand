CREATE TABLE "feedback_image" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"sha256" text,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_image_status" CHECK ("feedback_image"."status" in ('pending', 'processing', 'ready', 'failed')),
	CONSTRAINT "feedback_image_ready" CHECK ("feedback_image"."status" <> 'ready' or ("feedback_image"."sha256" ~ '^[0-9a-f]{64}$' and "feedback_image"."width" between 1 and 4096 and "feedback_image"."height" between 1 and 4096))
);
--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN "technik" jsonb;--> statement-breakpoint
ALTER TABLE "feedback_image" ADD CONSTRAINT "feedback_image_feedback_id_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_image_feedback_uq" ON "feedback_image" USING btree ("feedback_id");--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_technik" CHECK ("feedback"."technik" is null or (jsonb_typeof("feedback"."technik") = 'object' and octet_length("feedback"."technik"::text) <= 8192));--> statement-breakpoint
-- Nur über die Besitzer-Verbindung (wie feedback): die App-Rolle sieht keine Bilder der Rückmeldungen
REVOKE ALL ON feedback_image FROM bestand_app;--> statement-breakpoint
ALTER TABLE feedback_image ENABLE ROW LEVEL SECURITY;