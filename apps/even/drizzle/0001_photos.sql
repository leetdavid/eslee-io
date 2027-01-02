CREATE TABLE "even_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"entry_id" uuid,
	"member_id" uuid NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "even_photo" ADD CONSTRAINT "even_photo_group_id_even_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."even_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_photo" ADD CONSTRAINT "even_photo_entry_id_even_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."even_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_photo" ADD CONSTRAINT "even_photo_member_id_even_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."even_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "even_photo_entry_idx" ON "even_photo" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "even_photo_group_idx" ON "even_photo" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "even_photo_member_idx" ON "even_photo" USING btree ("member_id");