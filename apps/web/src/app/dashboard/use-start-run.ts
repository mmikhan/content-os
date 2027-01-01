import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

const STARTED = {
  draft_writer: "Writing your draft",
  hook_lab: "Finding opening lines",
  idea_engine: "Looking for ideas",
};

/** Starts a bot. The dashboard then checks back until it's done. */
export const useStartRun = () => {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.run.start.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSettled: async () =>
        await queryClient.invalidateQueries({ queryKey: orpc.dashboard.key() }),
      onSuccess: (_, { bot }) => {
        toast.success(STARTED[bot]);
      },
    })
  );
};
