"use client";

import { DropdownMenuItem } from "@content-os/ui/components/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";

export const BILLING_KEY = ["billing"];

export const BillingMenuItem = () => {
  const { data: session } = authClient.useSession();
  const plan = useQuery({
    meta: { silent: true },
    queryFn: async () => {
      const { data, error } = await authClient.customer.state();
      if (error) {
        throw new Error(error.message ?? "Billing is unavailable");
      }
      return (data?.active_subscriptions?.length ?? 0) > 0 ? "pro" : "free";
    },
    enabled: Boolean(session),
    queryKey: [...BILLING_KEY, "plan"],
    retry: false,
    staleTime: 60_000,
  });

  const openBilling = async () => {
    const { error } =
      plan.data === "pro"
        ? await authClient.customer.portal()
        : await authClient.checkout({ slug: "pro" });
    if (error) {
      toast.error("Billing didn't open. Try again in a moment.");
    }
  };

  if (!session) {
    return null;
  }

  if (!plan.data) {
    return (
      <DropdownMenuItem disabled>
        {plan.isError ? "Billing unavailable" : "Checking plan…"}
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenuItem onClick={openBilling}>
      {plan.data === "pro" ? "Manage subscription" : "Upgrade to Pro"}
    </DropdownMenuItem>
  );
};
