import { hasBlanks } from "@content-os/ai/text";
import { draft, publication } from "@content-os/db/schema/content";
import { socialAccount } from "@content-os/db/schema/social";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";

import { workspaceProcedure } from "../index";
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

export const draftRouter = {
  /**
   * Takes the exact drafts the person saw, so one that arrives while they are
   * clicking "Approve all" still waits for its own review.
   */
  approve: workspaceProcedure
    .input(z.object({ ids: z.array(z.uuid()).min(1).max(50) }))
    .handler(async ({ context, input }) => {
      const workspace = requireWorkspace(context.workspace);

      return await context.db.transaction(async (tx) => {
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
            scheduledFor: publication.scheduledFor,
          });
      });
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

      await context.db.transaction(async (tx) => {
        const owned = tx
          .select({ id: draft.id })
          .from(draft)
          .where(
            and(
              eq(draft.workspaceId, workspace.id),
              inArray(draft.id, input.ids)
            )
          );
        const removed = await tx
          .delete(publication)
          .where(
            and(
              inArray(publication.draftId, owned),
              eq(publication.status, "scheduled")
            )
          )
          .returning({ draftId: publication.draftId });
        if (removed.length === 0) {
          throw changed();
        }
        await tx
          .update(draft)
          .set({ status: "review" })
          .where(
            inArray(
              draft.id,
              removed.map(({ draftId }) => draftId)
            )
          );
      });
    }),
};
