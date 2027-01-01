"use client";

import { Auth } from "@content-os/ui/components/auth/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { BILLING_KEY } from "@/components/billing-menu-item";
import { orpc } from "@/utils/orpc";

export const AuthView = ({ path }: { path: string }) => {
  const queryClient = useQueryClient();

  // The next person to sign in on this browser must not see cached data.
  useEffect(() => {
    queryClient.removeQueries({ queryKey: orpc.key() });
    queryClient.removeQueries({ queryKey: BILLING_KEY });
  }, [queryClient]);

  return <Auth path={path} />;
};
