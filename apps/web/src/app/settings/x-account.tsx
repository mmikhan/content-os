import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@content-os/ui/components/alert-dialog";
import { Button } from "@content-os/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@content-os/ui/components/item";
import { cn } from "@content-os/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

const PROBLEMS: Record<string, string> = {
  denied: "You didn't give access, so X isn't connected.",
  expired: "That took too long. Connect X again.",
  failed: "X didn't connect. Try again in a minute.",
  "no-workspace": "Set up your workspace first, then connect X.",
  "other-account":
    "Another X account is connected. Disconnect it before adding this one.",
};

/** Shows how connecting went after X sends the person back here. */
export const XResult = () => {
  const router = useRouter();
  const result = useSearchParams().get("x");

  useEffect(() => {
    if (!result) {
      return;
    }
    if (result === "connected") {
      toast.success("X connected", { id: "x-result" });
    } else {
      toast.error(PROBLEMS[result] ?? PROBLEMS.failed, { id: "x-result" });
    }
    router.replace("/settings", { scroll: false });
  }, [result, router]);

  return null;
};

const Disconnect = ({ handle }: { handle: string }) => {
  const queryClient = useQueryClient();
  const disconnect = useMutation(
    orpc.account.disconnect.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: async () => {
        toast.success("X disconnected");
        await queryClient.invalidateQueries({ queryKey: orpc.key() });
      },
    })
  );

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button disabled={disconnect.isPending} size="sm" variant="ghost" />
        }
      >
        Disconnect
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Disconnect @{handle}?</AlertDialogTitle>
          <AlertDialogDescription>
            Scheduled posts won&apos;t go out. They move back to review. Posts
            already on X stay there.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => disconnect.mutate({})}>
            Disconnect
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

// Not a link: the router would try to load X's sign-in page inside the app.
const ConnectButton = ({ children }: { children: string }) => (
  <Button onClick={() => window.location.assign("/api/x/connect")} size="sm">
    {children}
  </Button>
);

export const XAccount = ({
  account,
  isAvailable,
}: {
  account: { handle: string; status: string } | null;
  isAvailable: boolean;
}) => {
  const isBroken = account?.status === "reconnect_required";
  const describe = () => {
    if (isBroken) {
      return "X needs you to connect again. Nothing goes out until you do.";
    }
    if (account) {
      return "Approved posts go out from this account.";
    }
    return isAvailable
      ? "Not connected"
      : "Connecting X isn't set up on this server yet.";
  };

  return (
    <Item className="px-0" size="sm">
      <ItemContent>
        <ItemTitle>{account ? `@${account.handle}` : "X"}</ItemTitle>
        <ItemDescription
          className={cn("line-clamp-none", isBroken && "text-destructive")}
        >
          {describe()}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {account ? <Disconnect handle={account.handle} /> : null}
        {isAvailable && !account ? (
          <ConnectButton>Connect X</ConnectButton>
        ) : null}
        {isAvailable && isBroken ? (
          <ConnectButton>Reconnect</ConnectButton>
        ) : null}
      </ItemActions>
    </Item>
  );
};
