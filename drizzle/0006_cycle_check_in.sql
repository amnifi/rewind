CREATE TABLE "cycle_check_in" (
	"user_id" text PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"slot" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cycle_check_in" ADD CONSTRAINT "cycle_check_in_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;