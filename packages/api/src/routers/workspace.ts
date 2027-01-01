import { user } from "@content-os/db/schema/auth";
import { workspace } from "@content-os/db/schema/workspace";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure } from "../index";
import { createSampleWorkspace } from "../lib/sample";
import { isTimeZone } from "../lib/slots";
import { profileInput } from "./settings";

export const workspaceRouter = {
  /** Replaces the sample, if there is one, with the person's own workspace. */
  create: protectedProcedure
    .input(profileInput.extend({ timeZone: z.string().refine(isTimeZone) }))
    .handler(async ({ context, input }) => {
      const ownerId = context.session.user.id;
      await context.db.transaction(async (tx) => {
        // Locks the account row so a double click can't make two workspaces.
        await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.id, ownerId))
          .for("update");
        const existing = await tx
          .select({ isSample: workspace.isSample })
          .from(workspace)
          .where(eq(workspace.ownerId, ownerId));
        if (existing.some(({ isSample }) => !isSample)) {
          return;
        }
        await tx.delete(workspace).where(eq(workspace.ownerId, ownerId));
        await tx.insert(workspace).values({
          name: "My workspace",
          niche: input.niche,
          ownerId,
          timezone: input.timeZone,
          voice: input.voice,
        });
      });
    }),

  loadSample: protectedProcedure
    .input(z.object({ timeZone: z.string().refine(isTimeZone) }))
    .handler(async ({ context, input }) => {
      await createSampleWorkspace(context.db, {
        now: new Date(),
        ownerId: context.session.user.id,
        timeZone: input.timeZone,
      });
    }),

  removeSample: protectedProcedure.handler(async ({ context }) => {
    await context.db
      .delete(workspace)
      .where(
        and(
          eq(workspace.ownerId, context.session.user.id),
          eq(workspace.isSample, true)
        )
      );
  }),
};
