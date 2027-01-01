import { workspace } from "@content-os/db/schema/workspace";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure } from "../index";
import { createSampleWorkspace } from "../lib/sample";
import { isTimeZone } from "../lib/slots";

export const workspaceRouter = {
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
