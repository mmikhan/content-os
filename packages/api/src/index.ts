import { workspace } from "@content-os/db/schema/workspace";
import { ORPCError, os } from "@orpc/server";
import { desc, eq } from "drizzle-orm";

import type { Context } from "./context";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireAuth = o.middleware(({ context, next }) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return next({
    context: {
      session: context.session,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireAuth);

/** Adds the signed-in person's workspace, or null before they have one. */
export const workspaceProcedure = protectedProcedure.use(
  async ({ context, next }) => {
    const [current] = await context.db
      .select()
      .from(workspace)
      .where(eq(workspace.ownerId, context.session.user.id))
      .orderBy(workspace.isSample, desc(workspace.createdAt))
      .limit(1);
    return next({ context: { workspace: current ?? null } });
  }
);

/** For anything that spends money or posts: sample workspaces can't do it. */
export const ownWorkspaceProcedure = workspaceProcedure.use(
  ({ context, next }) => {
    const { workspace: current } = context;
    if (!current || current.isSample) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "Set up your own workspace first.",
      });
    }
    return next({ context: { workspace: current } });
  }
);
