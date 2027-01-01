import { finishConnect } from "@content-os/api/lib/x-connect";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { createContext } from "@/context";
import { ENV } from "@/env.server";
import { X_COOKIE, X_COOKIE_OPTIONS } from "@/x-cookie";

export const GET = async (request: NextRequest) => {
  const { db, encryptionKey, session, xApp } = await createContext(request);
  const result =
    session && xApp
      ? await finishConnect(
          { app: xApp, db, encryptionKey },
          {
            attempt: request.cookies.get(X_COOKIE)?.value,
            search: request.nextUrl.search,
            userId: session.user.id,
          }
        )
      : "expired";

  const response = NextResponse.redirect(
    new URL(`/settings?x=${result}`, ENV.BETTER_AUTH_URL)
  );
  response.cookies.set(X_COOKIE, "", { ...X_COOKIE_OPTIONS, maxAge: 0 });
  return response;
};
