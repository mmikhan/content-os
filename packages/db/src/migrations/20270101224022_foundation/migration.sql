CREATE TYPE "bot_run_status" AS ENUM('queued', 'running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "draft_format" AS ENUM('post', 'thread', 'article', 'quote', 'graphic', 'video');--> statement-breakpoint
CREATE TYPE "draft_status" AS ENUM('writing', 'review', 'approved', 'discarded');--> statement-breakpoint
CREATE TYPE "idea_kind" AS ENUM('idea', 'hook', 'trend', 'outlier', 'swipe');--> statement-breakpoint
CREATE TYPE "publication_status" AS ENUM('scheduled', 'publishing', 'published', 'unknown', 'failed');--> statement-breakpoint
CREATE TYPE "social_account_status" AS ENUM('connected', 'reconnect_required', 'disconnected');--> statement-breakpoint
CREATE TYPE "platform" AS ENUM('x');--> statement-breakpoint
CREATE TYPE "ai_provider" AS ENUM('anthropic', 'google', 'openai', 'xai');--> statement-breakpoint
CREATE TYPE "bot" AS ENUM('trend_radar', 'outlier_research', 'niche_research', 'hook_lab', 'competitor_watch', 'idea_engine', 'draft_writer', 'analytics');--> statement-breakpoint
CREATE TYPE "credential_status" AS ENUM('active', 'invalid');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY,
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
	"id" text PRIMARY KEY,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auto_post_grant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"social_account_id" uuid NOT NULL,
	"granted_by" text NOT NULL,
	"allowed_formats" "draft_format"[] NOT NULL,
	"max_per_day" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_post_grant_window" CHECK ("ends_at" > "starts_at"),
	CONSTRAINT "auto_post_grant_daily_limit" CHECK ("max_per_day" > 0)
);
--> statement-breakpoint
CREATE TABLE "bot_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"bot" "bot" NOT NULL,
	"status" "bot_run_status" DEFAULT 'queued'::"bot_run_status" NOT NULL,
	"task" text NOT NULL,
	"summary" text,
	"error" text,
	"progress" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "bot_run_progress_range" CHECK ("progress" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "draft" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"idea_id" uuid,
	"format" "draft_format" NOT NULL,
	"status" "draft_status" DEFAULT 'writing'::"draft_status" NOT NULL,
	"title" text NOT NULL,
	"segments" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idea" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"bot" "bot" NOT NULL,
	"kind" "idea_kind" NOT NULL,
	"title" text NOT NULL,
	"detail" text,
	"source_post_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publication" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"draft_id" uuid NOT NULL,
	"social_account_id" uuid NOT NULL,
	"status" "publication_status" DEFAULT 'scheduled'::"publication_status" NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"approved_by" text,
	"auto_post_grant_id" uuid,
	"platform_post_id" text,
	"published_at" timestamp with time zone,
	"error" text,
	CONSTRAINT "publication_one_authorization" CHECK (num_nonnulls("approved_by", "auto_post_grant_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"platform" "platform" NOT NULL,
	"customer_paid" boolean NOT NULL,
	"operation" text NOT NULL,
	"units" integer NOT NULL,
	"estimated_cost_micros" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competitor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"platform" "platform" NOT NULL,
	"handle" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_metric" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"social_account_id" uuid NOT NULL,
	"day" date NOT NULL,
	"impressions" integer NOT NULL,
	"followers" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_app" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"platform" "platform" NOT NULL,
	"client_id" text NOT NULL,
	"encrypted_client_secret" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"platform" "platform" NOT NULL,
	"platform_app_id" uuid,
	"platform_account_id" text NOT NULL,
	"handle" text NOT NULL,
	"status" "social_account_status" DEFAULT 'connected'::"social_account_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid,
	"platform" "platform" NOT NULL,
	"platform_post_id" text NOT NULL,
	"author_handle" text NOT NULL,
	"text" text NOT NULL,
	"metrics" jsonb NOT NULL,
	"posted_at" timestamp with time zone NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_post_scope_post_unique" UNIQUE NULLS NOT DISTINCT("workspace_id","platform","platform_post_id")
);
--> statement-breakpoint
CREATE TABLE "ai_credential" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"provider" "ai_provider" NOT NULL,
	"encrypted_key" text NOT NULL,
	"key_hint" text NOT NULL,
	"status" "credential_status" DEFAULT 'active'::"credential_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bot_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspace_id" uuid NOT NULL,
	"bot" "bot" NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"provider" "ai_provider",
	"model" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"niche" text,
	"voice" text,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"default_provider" "ai_provider",
	"default_model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");--> statement-breakpoint
CREATE INDEX "auto_post_grant_account_ends_idx" ON "auto_post_grant" ("social_account_id","ends_at");--> statement-breakpoint
CREATE INDEX "auto_post_grant_granted_by_idx" ON "auto_post_grant" ("granted_by");--> statement-breakpoint
CREATE INDEX "bot_run_workspace_created_idx" ON "bot_run" ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "draft_workspace_status_idx" ON "draft" ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "draft_idea_idx" ON "draft" ("idea_id");--> statement-breakpoint
CREATE INDEX "idea_workspace_created_idx" ON "idea" ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "idea_source_post_idx" ON "idea" ("source_post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "publication_draft_account_idx" ON "publication" ("draft_id","social_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "publication_account_slot_idx" ON "publication" ("social_account_id","scheduled_for");--> statement-breakpoint
CREATE INDEX "publication_status_scheduled_idx" ON "publication" ("status","scheduled_for");--> statement-breakpoint
CREATE INDEX "publication_approved_by_idx" ON "publication" ("approved_by");--> statement-breakpoint
CREATE INDEX "publication_grant_idx" ON "publication" ("auto_post_grant_id");--> statement-breakpoint
CREATE INDEX "api_usage_workspace_created_idx" ON "api_usage" ("workspace_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "competitor_workspace_handle_idx" ON "competitor" ("workspace_id","platform","handle");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_metric_account_day_idx" ON "daily_metric" ("social_account_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_app_workspace_platform_idx" ON "platform_app" ("workspace_id","platform");--> statement-breakpoint
CREATE UNIQUE INDEX "social_account_workspace_account_idx" ON "social_account" ("workspace_id","platform","platform_account_id");--> statement-breakpoint
CREATE INDEX "social_account_platform_app_idx" ON "social_account" ("platform_app_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_credential_workspace_provider_idx" ON "ai_credential" ("workspace_id","provider");--> statement-breakpoint
CREATE UNIQUE INDEX "bot_config_workspace_bot_idx" ON "bot_config" ("workspace_id","bot");--> statement-breakpoint
CREATE INDEX "bot_config_bot_idx" ON "bot_config" ("bot");--> statement-breakpoint
CREATE INDEX "workspace_owner_idx" ON "workspace" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_one_sample_per_owner_idx" ON "workspace" ("owner_id") WHERE "is_sample";--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auto_post_grant" ADD CONSTRAINT "auto_post_grant_social_account_id_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_account"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auto_post_grant" ADD CONSTRAINT "auto_post_grant_granted_by_user_id_fkey" FOREIGN KEY ("granted_by") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_run" ADD CONSTRAINT "bot_run_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_idea_id_idea_id_fkey" FOREIGN KEY ("idea_id") REFERENCES "idea"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "idea" ADD CONSTRAINT "idea_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "idea" ADD CONSTRAINT "idea_source_post_id_source_post_id_fkey" FOREIGN KEY ("source_post_id") REFERENCES "source_post"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "publication" ADD CONSTRAINT "publication_draft_id_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "draft"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "publication" ADD CONSTRAINT "publication_social_account_id_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_account"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "publication" ADD CONSTRAINT "publication_approved_by_user_id_fkey" FOREIGN KEY ("approved_by") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "publication" ADD CONSTRAINT "publication_auto_post_grant_id_auto_post_grant_id_fkey" FOREIGN KEY ("auto_post_grant_id") REFERENCES "auto_post_grant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "api_usage" ADD CONSTRAINT "api_usage_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "competitor" ADD CONSTRAINT "competitor_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "daily_metric" ADD CONSTRAINT "daily_metric_social_account_id_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_account"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "platform_app" ADD CONSTRAINT "platform_app_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "social_account" ADD CONSTRAINT "social_account_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "social_account" ADD CONSTRAINT "social_account_platform_app_id_platform_app_id_fkey" FOREIGN KEY ("platform_app_id") REFERENCES "platform_app"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "source_post" ADD CONSTRAINT "source_post_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ai_credential" ADD CONSTRAINT "ai_credential_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_config" ADD CONSTRAINT "bot_config_workspace_id_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE CASCADE;