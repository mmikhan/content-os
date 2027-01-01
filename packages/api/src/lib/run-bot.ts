import { findHooks, findIdeas, writeDraft } from "@content-os/ai/bots";
import { WRITABLE_FORMATS } from "@content-os/ai/catalog";
import type { WritableFormat } from "@content-os/ai/catalog";
import { describeFailure } from "@content-os/ai/failures";
import { createModel } from "@content-os/ai/providers";
import type { Database } from "@content-os/db";
import { botRun, draft, idea } from "@content-os/db/schema/content";
import { workspace } from "@content-os/db/schema/workspace";
import { and, desc, eq, inArray } from "drizzle-orm";

import { markKeyInvalid, readKey } from "./credentials";

type Run = typeof botRun.$inferSelect;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

interface Result {
  /** Runs in the same transaction that marks the run as done. */
  save: (tx: Transaction) => Promise<unknown>;
  summary: string;
  usage: { inputTokens: number; outputTokens: number };
}

/** Problems the person can fix. Their message is shown as it is. */
class RunError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RunError";
  }
}

const ACTIVE = ["queued", "running"] as const;

export const failRun = async (db: Database, runId: string, error: string) => {
  await db.transaction(async (tx) => {
    const [failed] = await tx
      .update(botRun)
      .set({ error, finishedAt: new Date(), status: "failed" })
      .where(and(eq(botRun.id, runId), inArray(botRun.status, ACTIVE)))
      .returning({ draftId: botRun.draftId });
    if (failed?.draftId) {
      await tx
        .delete(draft)
        .where(and(eq(draft.id, failed.draftId), eq(draft.status, "writing")));
    }
  });
};

const isWritable = (format: string): format is WritableFormat =>
  (WRITABLE_FORMATS as readonly string[]).includes(format);

const work = async (
  db: Database,
  encryptionKey: string,
  run: Run
): Promise<Result> => {
  const { provider, workspaceId } = run;
  const [current] = await db
    .select()
    .from(workspace)
    .where(eq(workspace.id, workspaceId));
  if (!current || !provider || !run.model) {
    throw new RunError("Choose a model in Settings, then try again.");
  }
  const apiKey = await readKey({ db, encryptionKey, provider, workspaceId });
  if (!apiKey) {
    throw new RunError("Add a working AI key in Settings, then try again.");
  }

  const job = {
    model: createModel(provider, apiKey, run.model),
    profile: { niche: current.niche ?? "", voice: current.voice ?? "" },
  };

  if (run.bot === "idea_engine") {
    const saved = await db
      .select({ title: idea.title })
      .from(idea)
      .where(eq(idea.workspaceId, workspaceId))
      .orderBy(desc(idea.createdAt))
      .limit(40);
    const { results, usage } = await findIdeas({
      ...job,
      avoid: saved.map(({ title }) => title),
    });
    return {
      save: async (tx) =>
        await tx.insert(idea).values(
          results.map((result) => ({
            ...result,
            bot: "idea_engine" as const,
            kind: "idea" as const,
            workspaceId,
          }))
        ),
      summary: `${results.length} new ideas`,
      usage,
    };
  }

  const [source] = run.ideaId
    ? await db.select().from(idea).where(eq(idea.id, run.ideaId))
    : [];
  if (!source) {
    throw new RunError("That idea is gone. Pick another one.");
  }

  if (run.bot === "hook_lab") {
    const { results, usage } = await findHooks({ ...job, source });
    return {
      save: async (tx) =>
        await tx.insert(idea).values(
          results.map((result) => ({
            ...result,
            bot: "hook_lab" as const,
            kind: "hook" as const,
            workspaceId,
          }))
        ),
      summary: `${results.length} openings for “${source.title}”`,
      usage,
    };
  }

  const [target] = run.draftId
    ? await db.select().from(draft).where(eq(draft.id, run.draftId))
    : [];
  if (run.bot !== "draft_writer" || !target || !isWritable(target.format)) {
    throw new RunError("This bot can't do that yet.");
  }
  const { segments, title, usage } = await writeDraft({
    ...job,
    format: target.format,
    source,
  });
  if (segments.length === 0) {
    throw new RunError("The model sent back an empty draft. Try again.");
  }
  return {
    save: async (tx) =>
      await tx
        .update(draft)
        .set({ segments, status: "review", title: title || target.title })
        .where(and(eq(draft.id, target.id), eq(draft.status, "writing"))),
    summary: `“${title || target.title}” is ready for review`,
    usage,
  };
};

/**
 * Does one queued run. Safe to call again for the same run: finished ones are
 * left alone. Returns true when it's worth another attempt.
 */
export const runBot = async ({
  db,
  encryptionKey,
  isLastAttempt,
  runId,
}: {
  db: Database;
  encryptionKey: string;
  isLastAttempt: boolean;
  runId: string;
}) => {
  const [run] = await db
    .update(botRun)
    .set({ progress: 20, status: "running" })
    .where(and(eq(botRun.id, runId), inArray(botRun.status, ACTIVE)))
    .returning();
  if (!run) {
    return false;
  }

  try {
    const { save, summary, usage } = await work(db, encryptionKey, run);
    await db.transaction(async (tx) => {
      const [finished] = await tx
        .update(botRun)
        .set({
          ...usage,
          finishedAt: new Date(),
          progress: 100,
          status: "succeeded",
          summary,
        })
        .where(and(eq(botRun.id, runId), eq(botRun.status, "running")))
        .returning({ id: botRun.id });
      if (finished) {
        await save(tx);
      }
    });
    return false;
  } catch (error) {
    if (error instanceof RunError || !run.provider) {
      await failRun(
        db,
        runId,
        error instanceof RunError ? error.message : "Choose a model first."
      );
      return false;
    }

    const failure = describeFailure(error, run.provider);
    // The message is safe to log. The error itself can hold the whole request.
    console.error(`Bot run ${runId} failed: ${failure.message}`);
    if (failure.keyRejected) {
      await markKeyInvalid({
        db,
        encryptionKey,
        provider: run.provider,
        workspaceId: run.workspaceId,
      });
    }
    if (failure.retry && !isLastAttempt) {
      return true;
    }
    await failRun(db, runId, failure.message);
    return false;
  }
};
