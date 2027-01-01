import { SignedIn } from "@content-os/ui/components/auth/signed-in";
import type { Metadata } from "next";

import { Dashboard, DashboardSkeleton } from "./dashboard";

export const metadata: Metadata = { title: "Dashboard · Content OS" };

export default function DashboardPage() {
  return (
    <main className="bg-muted/40 px-4 py-6 lg:px-6">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-6">
        <SignedIn fallback={<DashboardSkeleton />}>
          <Dashboard />
        </SignedIn>
      </div>
    </main>
  );
}
