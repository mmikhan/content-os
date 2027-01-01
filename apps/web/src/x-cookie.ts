import { CONNECT_MINUTES } from "@content-os/api/lib/x-connect";

import { ENV } from "./env.server";

export const X_COOKIE = "x-connect";

/** Lax, so the browser still sends it when X redirects back. */
export const X_COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: CONNECT_MINUTES * 60,
  path: "/api/x",
  sameSite: "lax",
  secure: ENV.BETTER_AUTH_URL.startsWith("https:"),
} as const;
