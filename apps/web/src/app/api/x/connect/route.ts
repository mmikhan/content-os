import { beginConnect } from "@content-os/api/lib/x-connect";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { createContext } from "@/context";
import { ENV } from "@/env.server";
import { X_COOKIE, X_COOKIE_OPTIONS } from "@/x-cookie";

const to = (path: string) =>
  NextResponse.redirect(new URL(path, ENV.BETTER_AUTH_URL));

export const GET = async (request: NextRequest) => {
  const { db, encryptionKey, session, xApp } = await createContext(request);
  if (!session) {
    return to("/auth/sign-in?redirectTo=/settings");
  }
  if (!xApp) {
    return to("/settings?x=failed");
  }
  const started = await beginConnect(
    { app: xApp, db, encryptionKey },
    session.user.id
  );
  if (!started) {
    return to("/settings?x=no-workspace");
  }
  const response = NextResponse.redirect(started.url);
  response.cookies.set(X_COOKIE, started.attempt, X_COOKIE_OPTIONS);
  return response;
};
