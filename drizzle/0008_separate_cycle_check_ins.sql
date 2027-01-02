ALTER TABLE "cycle_settings" RENAME COLUMN "check_ins_enabled" TO "mood_check_ins_enabled";--> statement-breakpoint
ALTER TABLE "cycle_settings" ADD COLUMN "period_check_ins_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
UPDATE "cycle_settings" SET "period_check_ins_enabled" = false WHERE NOT "mood_check_ins_enabled";
