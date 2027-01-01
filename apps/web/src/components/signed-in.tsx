"use client";

import { useAuthenticate } from "@better-auth-ui/react";
import type { ReactNode } from "react";

import { authClient } from "@/lib/auth-client";

/**
 * Sends signed-out visitors to sign in. This only decides what to show, so the
 * page itself can stay static: the API checks the session on every request.
 */
export const SignedIn = ({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) => {
  const { data: session } = useAuthenticate(authClient);
  return session ? children : fallback;
};
