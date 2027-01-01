"use client";

import { AuthProvider } from "@content-os/ui/components/auth/auth-provider";
import { Toaster } from "@content-os/ui/components/sonner";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { Route } from "next";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

import { authClient } from "@/lib/auth-client";
import { getQueryClient } from "@/utils/orpc";

import { ThemeProvider } from "./theme-provider";

const AuthLink = ({
  href,
  to: _to,
  ...props
}: Omit<ComponentProps<"a">, "href" | "ref"> & {
  href: string;
  to?: string;
}) => <NextLink {...props} href={href as Route} prefetch={false} />;

export default function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  const router = useRouter();

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        <AuthProvider
          Link={AuthLink}
          authClient={authClient}
          emailAndPassword={{ forgotPassword: false }}
          navigate={({ replace, to }) => {
            if (replace) {
              router.replace(to as Route);
            } else {
              router.push(to as Route);
            }
          }}
          queryClient={queryClient}
          redirectTo="/dashboard"
        >
          {children}
        </AuthProvider>
        <ReactQueryDevtools />
      </QueryClientProvider>
      <Toaster richColors />
    </ThemeProvider>
  );
}
