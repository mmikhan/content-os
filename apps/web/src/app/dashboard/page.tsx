import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "../../services";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = { title: "Dashboard · Content OS" };

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  return <Dashboard />;
}
