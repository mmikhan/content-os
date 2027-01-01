import { buttonVariants } from "@content-os/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@content-os/ui/components/empty";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Payment received · Content OS" };

export default function SuccessPage() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Payment received</EmptyTitle>
        <EmptyDescription>
          Thanks for upgrading. Your plan updates within a minute.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link className={buttonVariants()} href="/dashboard">
          Go to your dashboard
        </Link>
      </EmptyContent>
    </Empty>
  );
}
