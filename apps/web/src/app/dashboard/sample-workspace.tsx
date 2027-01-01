"use client";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@content-os/ui/components/alert";
import { Button, buttonVariants } from "@content-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@content-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@content-os/ui/components/dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";

import { WorkspaceSetup } from "@/components/workspace-setup";
import { orpc } from "@/utils/orpc";

const useSettle = () => {
  const queryClient = useQueryClient();
  return {
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSuccess: async () =>
      await queryClient.invalidateQueries({ queryKey: orpc.dashboard.key() }),
  };
};

export const NoWorkspace = () => {
  const load = useMutation(
    orpc.workspace.loadSample.mutationOptions(useSettle())
  );

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle>
          <h1>Set up your workspace</h1>
        </CardTitle>
        <CardDescription>
          Two answers are enough to start. You can change them later.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <WorkspaceSetup />
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-3">
        <p className="text-muted-foreground text-xs">
          Just looking? The sample has made-up drafts and numbers.
        </p>
        <Button
          disabled={load.isPending}
          onClick={() =>
            load.mutate({
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            })
          }
          variant="outline"
        >
          {load.isPending ? "Loading sample…" : "Load sample workspace"}
        </Button>
      </CardFooter>
    </Card>
  );
};

const SettingsNotice = ({
  description,
  title,
}: {
  description: string;
  title: string;
}) => (
  <Alert>
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>{description}</AlertDescription>
    <AlertAction className="static mt-2 sm:absolute sm:mt-0">
      <Link className={buttonVariants({ size: "sm" })} href="/settings">
        Open settings
      </Link>
    </AlertAction>
  </Alert>
);

/** The next thing that keeps an own workspace from working, one at a time. */
export const SetupNotice = ({
  accountStatus,
  hasModel,
}: {
  accountStatus: string | undefined;
  hasModel: boolean;
}) => {
  if (accountStatus === "reconnect_required") {
    return (
      <SettingsNotice
        description="Nothing goes out until you connect your account again."
        title="X needs you to reconnect"
      />
    );
  }
  if (!hasModel) {
    return (
      <SettingsNotice
        description="Your bots need a key and a default model before they can work."
        title="Add an AI key to start writing"
      />
    );
  }
  return accountStatus ? null : (
    <SettingsNotice
      description="You can write and edit drafts now. Scheduling them needs your X account."
      title="Connect X to schedule posts"
    />
  );
};

export const SampleNotice = () => {
  const remove = useMutation(
    orpc.workspace.removeSample.mutationOptions(useSettle())
  );

  return (
    <Alert>
      <AlertTitle>You&apos;re looking at sample data</AlertTitle>
      <AlertDescription>
        The posts, numbers and bot activity are made up. Nothing here is posted
        to X.
      </AlertDescription>
      <AlertAction className="static mt-2 flex gap-2 sm:absolute sm:mt-0">
        <Dialog>
          <DialogTrigger render={<Button size="sm" />}>
            Set up your own
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Set up your workspace</DialogTitle>
              <DialogDescription>
                This replaces the sample workspace.
              </DialogDescription>
            </DialogHeader>
            <WorkspaceSetup />
          </DialogContent>
        </Dialog>
        <Button
          disabled={remove.isPending}
          onClick={() => remove.mutate({})}
          size="sm"
          variant="outline"
        >
          Remove
        </Button>
      </AlertAction>
    </Alert>
  );
};
