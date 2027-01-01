import { viewPaths } from "@better-auth-ui/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AuthView } from "./auth-view";

export const metadata: Metadata = { title: "Account · Content OS" };

// Password reset and email verification need an email sender. Add their paths
// here, and turn on `forgotPassword` in providers.tsx, once one is set up.
const PATHS = new Set<string>([
  viewPaths.auth.signIn,
  viewPaths.auth.signOut,
  viewPaths.auth.signUp,
]);

// The path decides between a page and a 404, so nothing can be shown before it.
export const instant = false;

export const generateStaticParams = () => [...PATHS].map((path) => ({ path }));

export default async function AuthPage({
  params,
}: {
  params: Promise<{ path: string }>;
}) {
  const { path } = await params;
  if (!PATHS.has(path)) {
    notFound();
  }

  return (
    <main className="bg-muted/40 flex items-center justify-center p-6">
      <AuthView path={path} />
    </main>
  );
}
