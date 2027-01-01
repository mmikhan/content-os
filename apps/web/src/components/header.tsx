"use client";
import Link from "next/link";

import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  return (
    <header className="flex items-center justify-between border-b px-4 py-2 lg:px-6">
      <Link href="/dashboard" className="text-sm font-semibold tracking-tight">
        Content OS
      </Link>
      <div className="flex items-center gap-2">
        <ModeToggle />
        <UserMenu />
      </div>
    </header>
  );
}
