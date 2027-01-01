"use client";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@content-os/ui/components/alert";
import { Button } from "@content-os/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@content-os/ui/components/empty";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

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
    <Empty>
      <EmptyHeader>
        <EmptyTitle>See how your content desk works</EmptyTitle>
        <EmptyDescription>
          Load a sample workspace to review drafts, fill the calendar and browse
          ideas. Nothing gets posted anywhere.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          disabled={load.isPending}
          onClick={() =>
            load.mutate({
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            })
          }
        >
          {load.isPending ? "Loading sample…" : "Load sample workspace"}
        </Button>
      </EmptyContent>
    </Empty>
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
      <AlertAction>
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
