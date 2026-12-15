CREATE TABLE "mail_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"to_address" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"last_error" text,
	CONSTRAINT "mail_outbox_to_len" CHECK (char_length("mail_outbox"."to_address") <= 254),
	CONSTRAINT "mail_outbox_subject_len" CHECK (char_length("mail_outbox"."subject") between 1 and 120),
	CONSTRAINT "mail_outbox_body_len" CHECK (char_length("mail_outbox"."body") between 1 and 10000)
);
--> statement-breakpoint
CREATE TABLE "stock_alert" (
	"stock_item_id" uuid PRIMARY KEY NOT NULL,
	"area_id" uuid NOT NULL,
	"below" boolean DEFAULT false NOT NULL,
	"notified_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "stock_alert" ADD CONSTRAINT "stock_alert_stock_item_id_stock_item_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "public"."stock_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_alert" ADD CONSTRAINT "stock_alert_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_outbox_due_idx" ON "mail_outbox" USING btree ("next_attempt_at") WHERE sent_at is null and failed_at is null;--> statement-breakpoint
-- Nur der Server bzw. Worker (Besitzer); die App-Rolle hat keinen Zugriff
REVOKE ALL ON mail_outbox, stock_alert FROM bestand_app;--> statement-breakpoint
ALTER TABLE mail_outbox ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE stock_alert ENABLE ROW LEVEL SECURITY;
