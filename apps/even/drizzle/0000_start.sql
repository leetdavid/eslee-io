CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"target_language" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "even_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"action" text NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "even_change_action" CHECK ("even_change"."action" IN ('added', 'changed', 'deleted', 'restored'))
);
--> statement-breakpoint
CREATE TABLE "even_comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "even_entry" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"amount" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"date" date NOT NULL,
	"category" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"split" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "even_entry_kind" CHECK ("even_entry"."kind" IN ('expense', 'payment')),
	CONSTRAINT "even_entry_split" CHECK ("even_entry"."split" IN ('equal', 'percent', 'exact')),
	CONSTRAINT "even_entry_amount" CHECK ("even_entry"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "even_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"currency" char(3) NOT NULL,
	"invite_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "even_group_invite_token_unique" UNIQUE("invite_token")
);
--> statement-breakpoint
CREATE TABLE "even_member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"user_id" text,
	"name" text NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"position" integer GENERATED ALWAYS AS IDENTITY (sequence name "even_member_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"joined_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	CONSTRAINT "even_member_group_user" UNIQUE("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "even_rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "even_rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "even_share" (
	"entry_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"paid" bigint,
	"owed" bigint,
	"percent" integer,
	CONSTRAINT "even_share_entry_id_member_id_pk" PRIMARY KEY("entry_id","member_id"),
	CONSTRAINT "even_share_paid" CHECK ("even_share"."paid" >= 0),
	CONSTRAINT "even_share_owed" CHECK ("even_share"."owed" >= 0),
	CONSTRAINT "even_share_percent" CHECK ("even_share"."percent" BETWEEN 0 AND 10000)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_change" ADD CONSTRAINT "even_change_entry_id_even_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."even_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_change" ADD CONSTRAINT "even_change_member_id_even_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."even_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_comment" ADD CONSTRAINT "even_comment_entry_id_even_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."even_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_comment" ADD CONSTRAINT "even_comment_member_id_even_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."even_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_entry" ADD CONSTRAINT "even_entry_group_id_even_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."even_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_member" ADD CONSTRAINT "even_member_group_id_even_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."even_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_member" ADD CONSTRAINT "even_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_share" ADD CONSTRAINT "even_share_entry_id_even_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."even_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "even_share" ADD CONSTRAINT "even_share_member_id_even_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."even_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "even_change_entry_idx" ON "even_change" USING btree ("entry_id","created_at");--> statement-breakpoint
CREATE INDEX "even_comment_entry_idx" ON "even_comment" USING btree ("entry_id","created_at");--> statement-breakpoint
CREATE INDEX "even_entry_group_idx" ON "even_entry" USING btree ("group_id","date","created_at");--> statement-breakpoint
CREATE INDEX "even_member_user_idx" ON "even_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "even_share_member_idx" ON "even_share" USING btree ("member_id");