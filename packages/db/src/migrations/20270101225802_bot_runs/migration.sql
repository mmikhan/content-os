ALTER TABLE "bot_run" ADD COLUMN "idea_id" uuid;--> statement-breakpoint
ALTER TABLE "bot_run" ADD COLUMN "draft_id" uuid;--> statement-breakpoint
ALTER TABLE "bot_run" ADD COLUMN "provider" "ai_provider";--> statement-breakpoint
ALTER TABLE "bot_run" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "bot_run" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "bot_run" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
CREATE INDEX "bot_run_idea_idx" ON "bot_run" ("idea_id");--> statement-breakpoint
CREATE INDEX "bot_run_draft_idx" ON "bot_run" ("draft_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bot_run_one_active_idx" ON "bot_run" ("workspace_id","bot",coalesce("idea_id", "workspace_id")) WHERE "status" in ('queued', 'running');--> statement-breakpoint
ALTER TABLE "bot_run" ADD CONSTRAINT "bot_run_idea_id_idea_id_fkey" FOREIGN KEY ("idea_id") REFERENCES "idea"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_run" ADD CONSTRAINT "bot_run_draft_id_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "draft"("id") ON DELETE SET NULL;