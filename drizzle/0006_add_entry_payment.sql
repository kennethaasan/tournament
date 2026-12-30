ALTER TABLE "entries" ADD COLUMN "is_paid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "payment_marked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "payment_marked_by" uuid;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_payment_marked_by_users_id_fk" FOREIGN KEY ("payment_marked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;