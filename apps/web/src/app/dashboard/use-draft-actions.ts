import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

import { formatSlot } from "./lib";
import type { Draft } from "./lib";

export const useDraftActions = (timeZone: string) => {
  const queryClient = useQueryClient();
  const settle = {
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSettled: async () =>
      await queryClient.invalidateQueries({ queryKey: orpc.dashboard.key() }),
  };

  // Moves the cards right away. Settling reloads the real state, which also
  // puts them back if the server said no.
  const move = async (
    ids: string[],
    to: Pick<Draft, "publicationStatus" | "scheduledFor" | "status">
  ) => {
    const queryKey = orpc.dashboard.get.queryKey();
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(
      queryKey,
      (overview) =>
        overview && {
          ...overview,
          drafts: overview.drafts.map((draft) =>
            ids.includes(draft.id) ? { ...draft, ...to } : draft
          ),
        }
    );
  };

  const unschedule = useMutation(
    orpc.draft.unschedule.mutationOptions({
      ...settle,
      onMutate: async ({ ids }) =>
        await move(ids, {
          publicationStatus: null,
          scheduledFor: null,
          status: "review",
        }),
    })
  );
  const discard = useMutation(
    orpc.draft.discard.mutationOptions({
      ...settle,
      onSuccess: () => {
        toast.success("Draft discarded");
      },
    })
  );
  const save = useMutation(
    orpc.draft.update.mutationOptions({
      ...settle,
      onSuccess: () => {
        toast.success("Draft saved");
      },
    })
  );
  const retry = useMutation(
    orpc.draft.retry.mutationOptions({
      ...settle,
      onSuccess: () => {
        toast.success("Sending it now");
      },
    })
  );
  const confirm = useMutation(orpc.draft.confirm.mutationOptions(settle));
  const approve = useMutation(
    orpc.draft.approve.mutationOptions({
      ...settle,
      onMutate: async ({ ids }) =>
        await move(ids, {
          publicationStatus: "scheduled",
          // The server picks the time.
          scheduledFor: null,
          status: "approved",
        }),
      onSuccess: (scheduled) => {
        const [first] = scheduled;
        toast.success(
          scheduled.length === 1 && first
            ? `Scheduled for ${formatSlot(first.scheduledFor, timeZone)}`
            : `${scheduled.length} drafts scheduled`,
          {
            action: {
              label: "Undo",
              onClick: () => {
                unschedule.mutate({
                  ids: scheduled.map(({ draftId }) => draftId),
                });
              },
            },
          }
        );
      },
    })
  );

  return {
    approve: (ids: string[]) => approve.mutate({ ids }),
    confirm: (id: string, isPosted: boolean) =>
      confirm.mutate({ id, isPosted }),
    discard: (id: string) => discard.mutate({ id }),
    isPending:
      approve.isPending ||
      confirm.isPending ||
      discard.isPending ||
      retry.isPending ||
      save.isPending ||
      unschedule.isPending,
    retry: (id: string) => retry.mutate({ id }),
    save: (draft: { id: string; segments: string[] }, onSaved: () => void) =>
      save.mutate(draft, { onSuccess: onSaved }),
    unschedule: (id: string) => unschedule.mutate({ ids: [id] }),
  };
};

export type DraftActions = ReturnType<typeof useDraftActions>;
