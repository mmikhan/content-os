import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

import { formatSlot } from "./lib";

export const useDraftActions = (timeZone: string) => {
  const queryClient = useQueryClient();
  const settle = {
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSettled: async () =>
      await queryClient.invalidateQueries({ queryKey: orpc.dashboard.key() }),
  };

  const unschedule = useMutation(orpc.draft.unschedule.mutationOptions(settle));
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
  const approve = useMutation(
    orpc.draft.approve.mutationOptions({
      ...settle,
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
    discard: (id: string) => discard.mutate({ id }),
    isPending:
      approve.isPending ||
      discard.isPending ||
      save.isPending ||
      unschedule.isPending,
    save: (draft: { id: string; segments: string[] }, onSaved: () => void) =>
      save.mutate(draft, { onSuccess: onSaved }),
    unschedule: (id: string) => unschedule.mutate({ ids: [id] }),
  };
};

export type DraftActions = ReturnType<typeof useDraftActions>;
