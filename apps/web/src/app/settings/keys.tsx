import { PROVIDER_INFO, PROVIDERS } from "@content-os/ai/catalog";
import type { Provider } from "@content-os/ai/catalog";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@content-os/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@content-os/ui/components/field";
import { Input } from "@content-os/ui/components/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@content-os/ui/components/item";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

interface Key {
  hint: string;
  provider: Provider;
  status: "active" | "invalid";
}

const KeyForm = ({
  onSaved,
  provider,
}: {
  onSaved: () => void;
  provider: Provider;
}) => {
  const queryClient = useQueryClient();
  const { keyUrl, name } = PROVIDER_INFO[provider];
  const save = useMutation(
    orpc.settings.saveKey.mutationOptions({
      // The key shouldn't outlive this form in memory.
      gcTime: 0,
      onSuccess: async () => {
        toast.success(`${name} key saved`);
        await queryClient.invalidateQueries({ queryKey: orpc.key() });
        onSaved();
      },
    })
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        save.mutate({ apiKey: String(data.get("apiKey")), provider });
      }}
    >
      <DialogHeader>
        <DialogTitle>{name} key</DialogTitle>
        <DialogDescription>
          Create one in your{" "}
          <a href={keyUrl} rel="noreferrer" target="_blank">
            {name} account
          </a>
          , then paste it here. We check that it works before saving it.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={save.isError}>
        <FieldLabel htmlFor="api-key">API key</FieldLabel>
        <Input
          aria-invalid={save.isError}
          autoComplete="off"
          id="api-key"
          maxLength={500}
          minLength={8}
          name="apiKey"
          required
          spellCheck={false}
          type="password"
        />
        {save.isError ? <FieldError>{save.error.message}</FieldError> : null}
      </Field>
      <DialogFooter>
        <Button disabled={save.isPending} type="submit">
          {save.isPending ? "Checking key…" : "Check and save"}
        </Button>
      </DialogFooter>
    </form>
  );
};

const RemoveKey = ({ provider }: { provider: Provider }) => {
  const queryClient = useQueryClient();
  const { name } = PROVIDER_INFO[provider];
  const remove = useMutation(
    orpc.settings.removeKey.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: async () => {
        toast.success(`${name} key removed`);
        await queryClient.invalidateQueries({ queryKey: orpc.key() });
      },
    })
  );

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Remove ${name} key`}
            disabled={remove.isPending}
            size="sm"
            variant="ghost"
          />
        }
      >
        Remove
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove your {name} key?</AlertDialogTitle>
          <AlertDialogDescription>
            Bots using {name} stop until you choose another model for them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => remove.mutate({ provider })}>
            Remove key
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const KeyRow = ({ provider, saved }: { provider: Provider; saved?: Key }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { name } = PROVIDER_INFO[provider];
  const isBroken = saved?.status === "invalid";

  return (
    <Item className="px-0" render={<li />} size="sm">
      <ItemContent>
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription className={isBroken ? "text-destructive" : undefined}>
          {isBroken ? `${name} stopped accepting this key. ` : ""}
          {saved ? `Ends in ${saved.hint}` : "No key"}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {saved ? <RemoveKey provider={provider} /> : null}
        <Dialog onOpenChange={setIsOpen} open={isOpen}>
          <DialogTrigger
            render={
              <Button
                aria-label={`${saved ? "Replace" : "Add"} ${name} key`}
                size="sm"
                variant="outline"
              />
            }
          >
            {saved ? "Replace" : "Add key"}
          </DialogTrigger>
          <DialogContent>
            <KeyForm onSaved={() => setIsOpen(false)} provider={provider} />
          </DialogContent>
        </Dialog>
      </ItemActions>
    </Item>
  );
};

export const Keys = ({ keys }: { keys: Key[] }) => (
  <ul className="divide-y">
    {PROVIDERS.map((provider) => (
      <KeyRow
        key={provider}
        provider={provider}
        saved={keys.find((key) => key.provider === provider)}
      />
    ))}
  </ul>
);
