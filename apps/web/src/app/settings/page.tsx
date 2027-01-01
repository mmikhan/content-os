import { SignedIn } from "@content-os/ui/components/auth/signed-in";
import type { Metadata } from "next";

import { Settings, SettingsSkeleton } from "./settings";

export const metadata: Metadata = { title: "Settings · Content OS" };

export default function SettingsPage() {
  return (
    <main className="bg-muted/40 px-4 py-6 lg:px-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <SignedIn fallback={<SettingsSkeleton />}>
          <Settings />
        </SignedIn>
      </div>
    </main>
  );
}
