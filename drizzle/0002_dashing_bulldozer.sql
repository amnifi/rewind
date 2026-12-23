CREATE TABLE "cycle_share" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"grantee_id" text NOT NULL,
	"access" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cycle_day_log" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "cycle_period" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "cycle_share" ADD CONSTRAINT "cycle_share_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cycle_share" ADD CONSTRAINT "cycle_share_grantee_id_user_id_fk" FOREIGN KEY ("grantee_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cycle_share_owner_grantee_idx" ON "cycle_share" USING btree ("owner_id","grantee_id");--> statement-breakpoint
CREATE INDEX "cycle_share_granteeId_idx" ON "cycle_share" USING btree ("grantee_id");--> statement-breakpoint
ALTER TABLE "cycle_day_log" ADD CONSTRAINT "cycle_day_log_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cycle_period" ADD CONSTRAINT "cycle_period_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;