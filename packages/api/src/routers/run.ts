import { WRITABLE_FORMATS } from "@content-os/ai/catalog";
import { botRun, draft, idea } from "@content-os/db/schema/content";
import {
  aiCredential,
  botConfig,
  workspace as workspaceTable,
} from "@content-os/db/schema/workspace";
import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";

import { ownWorkspaceProcedure } from "../index";
import { failRun } from "../lib/run-bot";

const MAX_ACTIVE = 5;
const STALE_AFTER = 15 * 60_000;

const startInput = z.discriminatedUnion("bot", [
  z.object({ bot: z.literal("idea_engine") }),
  z.object({ bot: z.literal("hook_lab"), ideaId: z.uuid() }),
  z.object({
    bot: z.literal("draft_writer"),
    format: z.enum(WRITABLE_FORMATS),
    ideaId: z.uuid(),
  }),
]);

const TASKS = {
  draft_writer: (title: string) => `Writing “${title}”`,
  hook_lab: (title: string) => `Finding openings for “${title}”`,
  idea_engine: () => "Looking for new ideas",
};

const blocked = (message: string) =>
  new ORPCError("PRECONDITION_FAILED", { message });

export const runRouter = {
  start: ownWorkspaceProcedure
    .input(startInput)
    .handler(async ({ context, input }) => {
      const { db, workspace } = context;

      // A run that lost its worker would otherwise block new ones forever.
      const stale = await db
        .select({ id: botRun.id })
        .from(botRun)
        .where(
          and(
            eq(botRun.workspaceId, workspace.id),
            inArray(botRun.status, ["queued", "running"]),
            lt(botRun.createdAt, new Date(Date.now() - STALE_AFTER))
          )
        );
      await Promise.all(
        stale.map(async ({ id }) => {
          await failRun(db, id, "This took too long. Try again.");
        })
      );

      const runId = await db.transaction(async (tx) => {
        // The lock keeps the limit below honest when requests arrive together.
        await tx
          .select({ id: workspaceTable.id })
          .from(workspaceTable)
          .where(eq(workspaceTable.id, workspace.id))
          .for("update");

        const [override] = await tx
          .select()
          .from(botConfig)
          .where(
            and(
              eq(botConfig.workspaceId, workspace.id),
              eq(botConfig.bot, input.bot)
            )
          );
        const provider = override?.provider ?? workspace.defaultProvider;
        const model = override?.model ?? workspace.defaultModel;
        if (!provider || !model) {
          throw blocked("Add an AI key and choose a model in Settings first.");
        }
        const [credential] = await tx
          .select({ status: aiCredential.status })
          .from(aiCredential)
          .where(
            and(
              eq(aiCredential.workspaceId, workspace.id),
              eq(aiCredential.provider, provider)
            )
          );
        if (credential?.status !== "active") {
          throw blocked(
            "Your AI key stopped working. Add it again in Settings."
          );
        }

        const [active] = await tx
          .select({ total: count() })
          .from(botRun)
          .where(
            and(
              eq(botRun.workspaceId, workspace.id),
              inArray(botRun.status, ["queued", "running"])
            )
          );
        if ((active?.total ?? 0) >= MAX_ACTIVE) {
          throw new ORPCError("TOO_MANY_REQUESTS", {
            message: "Your bots are busy. Wait for one to finish.",
          });
        }

        let title = "";
        if (input.bot !== "idea_engine") {
          const [source] = await tx
            .select({ title: idea.title })
            .from(idea)
            .where(
              and(eq(idea.id, input.ideaId), eq(idea.workspaceId, workspace.id))
            );
          if (!source) {
            throw new ORPCError("NOT_FOUND", {
              message: "That idea is gone. Pick another one.",
            });
          }
          ({ title } = source);
        }

        const [target] =
          input.bot === "draft_writer"
            ? await tx
                .insert(draft)
                .values({
                  format: input.format,
                  ideaId: input.ideaId,
                  segments: [],
                  title,
                  workspaceId: workspace.id,
                })
                .returning({ id: draft.id })
            : [];

        const [created] = await tx
          .insert(botRun)
          .values({
            bot: input.bot,
            draftId: target?.id,
            ideaId: input.bot === "idea_engine" ? null : input.ideaId,
            model,
            provider,
            task: TASKS[input.bot](title),
            workspaceId: workspace.id,
          })
          .onConflictDoNothing()
          .returning({ id: botRun.id });
        if (!created) {
          throw new ORPCError("CONFLICT", {
            message: "That's already being worked on.",
          });
        }
        return created.id;
      });

      try {
        await context.startRun(runId);
      } catch (error) {
        console.error(`Bot run ${runId} didn't start`, error);
        await failRun(db, runId, "This didn't start. Try again.");
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "This didn't start. Try again.",
        });
      }
    }),
};
