"use client";

import { Button } from "@content-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@content-os/ui/components/card";
import { Skeleton } from "@content-os/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense } from "react";
import { toast } from "sonner";

import { ProfileForm } from "@/components/profile-form";
import { WorkspaceSetup } from "@/components/workspace-setup";
import { orpc } from "@/utils/orpc";

import { Keys } from "./keys";
import { Models } from "./models";
import { XAccount, XResult } from "./x-account";

const Profile = ({ niche, voice }: { niche: string; voice: string }) => {
  const queryClient = useQueryClient();
  const save = useMutation(
    orpc.settings.saveProfile.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: async () => {
        toast.success("Profile saved");
        await queryClient.invalidateQueries({ queryKey: orpc.settings.key() });
      },
    })
  );

  return (
    <ProfileForm
      isPending={save.isPending}
      onSubmit={(profile) => save.mutate(profile)}
      profile={{ niche, voice }}
      submitLabel="Save"
    />
  );
};

export const SettingsSkeleton = () => (
  <>
    <Skeleton className="h-64 w-full" />
    <Skeleton className="h-72 w-full" />
    <Skeleton className="h-72 w-full" />
  </>
);

const LoadedSettings = () => {
  const settings = useQuery(orpc.settings.get.queryOptions());

  if (settings.data === undefined) {
    return settings.isError ? (
      <div className="flex flex-col items-start gap-3">
        <p>Your settings didn&apos;t load.</p>
        <Button onClick={async () => await settings.refetch()}>
          Try again
        </Button>
      </div>
    ) : (
      <SettingsSkeleton />
    );
  }

  if (settings.data === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Set up your workspace</CardTitle>
          <CardDescription>
            You can add your AI key once this is done. It replaces the sample
            workspace, if you loaded it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WorkspaceSetup />
        </CardContent>
      </Card>
    );
  }

  const { bots, defaultModel, defaultProvider, keys, niche, voice, x } =
    settings.data;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>About you</CardTitle>
        </CardHeader>
        <CardContent>
          <Profile niche={niche} voice={voice} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>X account</CardTitle>
        </CardHeader>
        <CardContent>
          <XAccount {...x} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>AI keys</CardTitle>
          <CardDescription>
            Bots run on your own account with the provider, and you pay them
            directly. Keys are stored encrypted.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Keys keys={keys} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Models</CardTitle>
          <CardDescription>
            Every bot uses the default model unless you give it its own.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Models
            bots={bots}
            defaultChoice={
              defaultModel && defaultProvider
                ? { model: defaultModel, provider: defaultProvider }
                : null
            }
            providers={keys
              .filter(({ status }) => status === "active")
              .map(({ provider }) => provider)}
          />
        </CardContent>
      </Card>
    </>
  );
};

export const Settings = () => (
  <>
    {/* The address is only known in the browser, so the page stays static. */}
    <Suspense>
      <XResult />
    </Suspense>
    <LoadedSettings />
  </>
);
