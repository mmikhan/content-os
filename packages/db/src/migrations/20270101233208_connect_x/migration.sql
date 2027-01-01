CREATE TABLE "social_credential" (
	"social_account_id" uuid PRIMARY KEY,
	"encrypted_token" text NOT NULL,
	"revision" uuid DEFAULT gen_random_uuid() NOT NULL,
	"lease_token" uuid,
	"lease_expires_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "publication" ADD COLUMN "platform_post_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "publication" DROP COLUMN "platform_post_id";--> statement-breakpoint
ALTER TABLE "social_credential" ADD CONSTRAINT "social_credential_social_account_id_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_account"("id") ON DELETE CASCADE;