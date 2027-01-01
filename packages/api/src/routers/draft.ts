import { hasBlanks, isOverLimit } from "@content-os/ai/text";
import { draft, publication } from "@content-os/db/schema/content";
import { socialAccount } from "@content-os/db/schema/social";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, lt, or } from "drizzle-orm";
import { z } from "zod";

import type { Context } from "../context";
import { workspaceProcedure } from "../index";
import { giveUpPublishing, neverSent } from "../lib/publish";
import { nextFreeSlots } from "../lib/slots";

const requireWorkspace = <T>(workspace: T | null): T => {
  if (!workspace) {
    throw new ORPCError("NOT_FOUND", { message: "No workspace yet" });
  }
  return workspace;
};

const changed = () =>
  new ORPCError("CONFLICT", {
    message: "This draft has changed. Check its latest status and try again.",
  });

/** A post this far past its time has lost its background job. */
export const LATE_AFTER = 10 * 60_000;

type Scope = Pick<Context, "db"> & { workspaceId: string };

const ownedDrafts = ({ db, workspaceId }: Scope, ids: string[]) =>
  db
    .select({ id: draft.id })
    .from(draft)
    .where(and(eq(draft.workspaceId, workspaceId), inArray(draft.id, ids)));

/** Takes posts off the calendar and back to review. Returns how many. */
const returnToReview = async (scope: Scope, ids: string[]) =>
  await scope.db.transaction(async (tx) => {
    const removed = await tx
      .delete(publication)
      .where(
        and(inArray(publication.draftId, ownedDrafts(scope, ids)), neverSent)
      )
      .returning({ draftId: publication.draftId });
    if (removed.length > 0) {
      await tx
        .update(draft)
        .set({ status: "review" })
        .where(
          inArray(
            draft.id,
            removed.map(({ draftId }) => draftId)
          )
        );
    }
    return removed.length;
  });

export const draftRouter = {
  /**
   * Takes the exact drafts the person saw, so one that arrives while they are
   * clicking "Approve all" still waits for its own review.
   */
  approve: workspaceProcedure
    .input(z.object({ ids: z.array(z.uuid()).min(1).max(50) }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);

      const booked = await context.db.transaction(async (tx) => {
        // The lock makes simultaneous approvals pick different times.
        const [account] = await tx
          .select({ id: socialAccount.id })
          .from(socialAccount)
          .where(
            and(
              eq(socialAccount.workspaceId, workspace.id),
              eq(socialAccount.status, "connected")
            )
          )
          .orderBy(socialAccount.createdAt)
          .limit(1)
          .for("update");
        if (!account) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Connect an account before approving posts.",
          });
        }

        const approved = await tx
          .update(draft)
          .set({ status: "approved" })
          .where(
            and(
              eq(draft.workspaceId, workspace.id),
              eq(draft.status, "review"),
              inArray(draft.id, input.ids)
            )
          )
          .returning({ id: draft.id, segments: draft.segments });
        if (approved.length === 0) {
          throw changed();
        }
        // Throwing rolls the approval back.
        if (approved.some(({ segments }) => hasBlanks(segments))) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Fill in the parts in [brackets] before approving.",
          });
        }

        if (approved.some(({ segments }) => isOverLimit(segments))) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Shorten every post to X's 280 characters first.",
          });
        }

        const now = new Date();
        const taken = await tx
          .select({ at: publication.scheduledFor })
          .from(publication)
          .where(
            and(
              eq(publication.socialAccountId, account.id),
              gt(publication.scheduledFor, now)
            )
          );
        const slots = nextFreeSlots({
          count: approved.length,
          now,
          taken: taken.map(({ at }) => at),
          timeZone: workspace.timezone,
        });

        const approvedIds = new Set(approved.map(({ id }) => id));
        const ordered = [...new Set(input.ids)].filter((id) =>
          approvedIds.has(id)
        );
        return await tx
          .insert(publication)
          .values(
            ordered.flatMap((draftId, index) => {
              const scheduledFor = slots[index];
              return scheduledFor
                ? [
                    {
                      approvedBy: context.session.user.id,
                      draftId,
                      scheduledFor,
                      socialAccountId: account.id,
                    },
                  ]
                : [];
            })
          )
          .returning({
            draftId: publication.draftId,
            id: publication.id,
            scheduledFor: publication.scheduledFor,
          });
      });

      // Sample posts are only for show.
      if (!workspace.isSample) {
        try {
          await Promise.all(
            booked.map(async ({ id, scheduledFor }) => {
              await context.startPublication(id, scheduledFor);
            })
          );
        } catch (error) {
          console.error("Scheduling didn't start", error);
          await returnToReview(
            { db: context.db, workspaceId: workspace.id },
            booked.map(({ draftId }) => draftId)
          );
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Scheduling didn't work. Try again.",
          });
        }
      }
      return booked.map(({ draftId, scheduledFor }) => ({
        draftId,
        scheduledFor,
      }));
    }),

  /** Settles a post we couldn't confirm. Only the person can see if it's up. */
  confirm: workspaceProcedure
    .input(z.object({ id: z.uuid(), isPosted: z.boolean() }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);
      const [settled] = await context.db
        .update(publication)
        .set(
          input.isPosted
            ? { publishedAt: new Date(), status: "published" }
            : { error: "This didn't go out.", status: "failed" }
        )
        .where(
          and(
            inArray(
              publication.draftId,
              ownedDrafts({ db: context.db, workspaceId: workspace.id }, [
                input.id,
              ])
            ),
            eq(publication.status, "unknown")
          )
        )
        .returning({ id: publication.id });
      if (!settled) {
        throw changed();
      }
    }),

  discard: workspaceProcedure
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);
      const [discarded] = await context.db
        .update(draft)
        .set({ status: "discarded" })
        .where(
          and(
            eq(draft.id, input.id),
            eq(draft.workspaceId, workspace.id),
            eq(draft.status, "review")
          )
        )
        .returning({ id: draft.id });
      if (!discarded) {
        throw changed();
      }
    }),

  /** Sends a stopped post now. A thread carries on where it stopped. */
  retry: workspaceProcedure
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);
      const { db } = context;
      const now = new Date();
      const [account] = await db
        .select({ id: socialAccount.id })
        .from(socialAccount)
        .where(
          and(
            eq(socialAccount.workspaceId, workspace.id),
            eq(socialAccount.status, "connected")
          )
        );
      if (!account || workspace.isSample) {
        throw new ORPCError("PRECONDITION_FAILED", {
          message: "Connect your X account in Settings first.",
        });
      }
      const [retried] = await db
        .update(publication)
        .set({ error: null, scheduledFor: now, status: "scheduled" })
        .where(
          and(
            inArray(
              publication.draftId,
              ownedDrafts({ db, workspaceId: workspace.id }, [input.id])
            ),
            eq(publication.socialAccountId, account.id),
            or(
              eq(publication.status, "failed"),
              and(
                eq(publication.status, "scheduled"),
                lt(
                  publication.scheduledFor,
                  new Date(now.getTime() - LATE_AFTER)
                )
              )
            )
          )
        )
        .returning({ id: publication.id });
      if (!retried) {
        throw changed();
      }
      try {
        await context.startPublication(retried.id, now);
      } catch (error) {
        console.error("Publishing didn't start", error);
        await giveUpPublishing(db, retried.id);
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "This didn't start. Try again.",
        });
      }
    }),

  update: workspaceProcedure
    .input(
      z.object({
        id: z.uuid(),
        segments: z.array(z.string().trim().min(1).max(25_000)).min(1).max(25),
      })
    )
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);
      const [updated] = await context.db
        .update(draft)
        .set({ segments: input.segments })
        .where(
          and(
            eq(draft.id, input.id),
            eq(draft.workspaceId, workspace.id),
            eq(draft.status, "review")
          )
        )
        .returning({ id: draft.id });
      if (!updated) {
        throw changed();
      }
    }),

  /** Takes approved drafts off the calendar and back to review. */
  unschedule: workspaceProcedure
    .input(z.object({ ids: z.array(z.uuid()).min(1).max(50) }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);
      const returned = await returnToReview(
        { db: context.db, workspaceId: workspace.id },
        input.ids
      );
      if (returned === 0) {
        throw changed();
      }
    }),
};
