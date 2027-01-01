import type { RouterClient } from "@orpc/server";

import { publicProcedure } from "../index";
import { dashboardRouter } from "./dashboard";
import { draftRouter } from "./draft";
import { workspaceRouter } from "./workspace";

export const appRouter = {
  dashboard: dashboardRouter,
  draft: draftRouter,
  healthCheck: publicProcedure.handler(() => "OK"),
  workspace: workspaceRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
