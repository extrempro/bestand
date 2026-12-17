CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"page" text,
	"app_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone,
	CONSTRAINT "feedback_kind" CHECK ("feedback"."kind" in ('fehler', 'idee')),
	CONSTRAINT "feedback_text_len" CHECK (char_length("feedback"."text") between 3 and 2000),
	CONSTRAINT "feedback_page" CHECK ("feedback"."page" is null or ("feedback"."page" ~ '^/[A-Za-z0-9/_.-]{0,200}$' and position('//' in "feedback"."page") = 0 and position('/.' in "feedback"."page") = 0)),
	CONSTRAINT "feedback_version" CHECK (char_length("feedback"."app_version") <= 40)
);
--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_created_idx" ON "feedback" USING btree ("created_at");--> statement-breakpoint
-- Nur der Server (Besitzer-Verbindung); die App-Rolle hat keinen Zugriff
REVOKE ALL ON feedback FROM bestand_app;--> statement-breakpoint
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
