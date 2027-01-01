"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

import { ProfileForm } from "./profile-form";

export const WorkspaceSetup = () => {
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.workspace.create.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: async () =>
        await queryClient.invalidateQueries({ queryKey: orpc.key() }),
    })
  );

  return (
    <ProfileForm
      isPending={create.isPending}
      onSubmit={(profile) =>
        create.mutate({
          ...profile,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
      }
      submitLabel="Create workspace"
    />
  );
};
