ALTER TABLE "cycle_check_in" ADD COLUMN "attempts" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "cycle_check_in" ADD COLUMN "retry_at" timestamp with time zone;