import type { RouterClient } from "@orpc/server";

import { publicProcedure } from "../index";
import { accountRouter } from "./account";
import { dashboardRouter } from "./dashboard";
import { draftRouter } from "./draft";
import { runRouter } from "./run";
import { settingsRouter } from "./settings";
import { workspaceRouter } from "./workspace";

export const appRouter = {
  account: accountRouter,
  dashboard: dashboardRouter,
  draft: draftRouter,
  healthCheck: publicProcedure.handler(() => "OK"),
  run: runRouter,
  settings: settingsRouter,
  workspace: workspaceRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
