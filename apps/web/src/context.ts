import type { Context as ApiContext } from "@content-os/api/context";
import type { NextRequest } from "next/server";
import { start } from "workflow/api";

import { ENV } from "./env.server";
import { auth, db } from "./services";
import { botRunWorkflow } from "./workflows/bot-run";
import { publishWorkflow } from "./workflows/publish";
import { getXApp } from "./x-app";

export const createContext = async (req: NextRequest): Promise<ApiContext> => {
  const session = await auth.api.getSession({
    headers: req.headers,
  });
  return {
    db,
    encryptionKey: ENV.CREDENTIAL_ENCRYPTION_KEY,
    session,
    startPublication: async (publicationId, at) => {
      await start(publishWorkflow, [publicationId, at]);
    },
    startRun: async (runId) => {
      await start(botRunWorkflow, [runId]);
    },
    xApp: getXApp(),
  };
};
