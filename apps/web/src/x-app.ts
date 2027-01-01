import type { XApp } from "@content-os/api/lib/x-tokens";

import { ENV } from "./env.server";

export const getXApp = (): XApp | null =>
  ENV.X_CLIENT_ID && ENV.X_CLIENT_SECRET
    ? {
        clientId: ENV.X_CLIENT_ID,
        clientSecret: ENV.X_CLIENT_SECRET,
        redirectUri: new URL("/api/x/callback", ENV.BETTER_AUTH_URL).href,
      }
    : null;
