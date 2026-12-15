CREATE INDEX "carrier_movement_frist_idx" ON "carrier_movement" USING btree ("at") WHERE person_id is not null;--> statement-breakpoint
CREATE INDEX "item_event_frist_idx" ON "item_event" USING btree ("at") WHERE person_id is not null;--> statement-breakpoint
CREATE INDEX "stock_event_frist_idx" ON "stock_event" USING btree ("at") WHERE person_id is not null;