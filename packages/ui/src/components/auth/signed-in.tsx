"use client";

import { useAuth, useAuthenticate } from "@better-auth-ui/react";
import type { ReactNode } from "react";

/**
 * Sends signed-out visitors to sign in. This only decides what to show, so the
 * page itself can stay static: the API checks the session on every request.
 * It lives beside AuthProvider because pnpm can install Better Auth UI once per
 * package, and two copies don't share a React context.
 */
export const SignedIn = ({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) => {
  const { authClient } = useAuth();
  const { data: session } = useAuthenticate(authClient);
  return session ? children : fallback;
};
