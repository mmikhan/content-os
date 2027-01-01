"use client";
import { UserButton } from "@content-os/ui/components/auth/user/user-button";
import { Settings } from "lucide-react";
import Link from "next/link";

import { BillingMenuItem } from "./billing-menu-item";
import { ModeToggle } from "./mode-toggle";

const MENU_ITEMS = [
  {
    href: "/settings",
    icon: <Settings className="text-muted-foreground" />,
    label: "Settings",
    visibility: "authenticated" as const,
  },
  <BillingMenuItem key="billing" />,
];

export default function Header() {
  return (
    <header className="flex items-center justify-between border-b px-4 py-2 lg:px-6">
      <Link href="/dashboard" className="text-sm font-semibold tracking-tight">
        Content OS
      </Link>
      <div className="flex items-center gap-2">
        <ModeToggle />
        <UserButton align="end" hideSettings links={MENU_ITEMS} size="icon" />
      </div>
    </header>
  );
}
