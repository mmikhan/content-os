import { PROVIDER_INFO, WRITING_BOTS } from "@content-os/ai/catalog";
import type { Provider, WritingBot } from "@content-os/ai/catalog";
import { Button } from "@content-os/ui/components/button";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@content-os/ui/components/combobox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@content-os/ui/components/field";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { BOT_NAMES } from "@/app/dashboard/lib";
import { orpc } from "@/utils/orpc";

interface Choice {
  model: string;
  provider: Provider;
}

interface Option extends Choice {
  name: string;
}

interface Group {
  items: Option[];
  provider: Provider;
}

const BOT_JOBS: Record<WritingBot, string> = {
  draft_writer: "Writes posts and threads from an idea.",
  hook_lab: "Finds opening lines for an idea.",
  idea_engine: "Suggests what to post about.",
};

const ModelPicker = ({
  bot,
  choice,
  description,
  groups,
  label,
}: {
  bot: WritingBot | null;
  choice: Choice | null;
  description: string;
  groups: Group[];
  label: string;
}) => {
  const queryClient = useQueryClient();
  const save = useMutation(
    orpc.settings.setModel.mutationOptions({
      onError: (error) => {
        toast.error(error.message);
      },
      onSuccess: async () =>
        await queryClient.invalidateQueries({ queryKey: orpc.key() }),
    })
  );

  const current = save.isPending ? save.variables.choice : choice;
  const known = groups
    .flatMap(({ items }) => items)
    .find(
      ({ model, provider }) =>
        model === current?.model && provider === current.provider
    );
  const id = `model-${bot ?? "default"}`;

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Combobox
        isItemEqualToValue={(a: Option, b: Option) =>
          a.model === b.model && a.provider === b.provider
        }
        items={groups}
        itemToStringLabel={(option: Option) => option.name}
        onValueChange={(option) => {
          // Emptying the box sends a bot back to the default. The default
          // itself can only be swapped for another model.
          if (option || bot) {
            save.mutate({
              bot,
              choice: option && {
                model: option.model,
                provider: option.provider,
              },
            });
          }
        }}
        value={known ?? (current ? { ...current, name: current.model } : null)}
      >
        <ComboboxInput
          aria-describedby={`${id}-help`}
          id={id}
          placeholder={bot ? "Same as default" : "Choose a model"}
          showClear={Boolean(bot && current)}
        />
        <ComboboxContent>
          <ComboboxEmpty>No models found.</ComboboxEmpty>
          <ComboboxList>
            {(group: Group) => (
              <ComboboxGroup items={group.items} key={group.provider}>
                <ComboboxLabel>
                  {PROVIDER_INFO[group.provider].name}
                </ComboboxLabel>
                <ComboboxCollection>
                  {(option: Option) => (
                    <ComboboxItem key={option.model} value={option}>
                      {option.name}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldDescription id={`${id}-help`}>{description}</FieldDescription>
    </Field>
  );
};

export const Models = ({
  bots,
  defaultChoice,
  providers,
}: {
  bots: { bot: string; model: string | null; provider: Provider | null }[];
  defaultChoice: Choice | null;
  providers: Provider[];
}) => {
  const lists = useQueries({
    queries: providers.map((provider) =>
      orpc.settings.models.queryOptions({
        input: { provider },
        meta: { silent: true },
        retry: false,
        staleTime: 10 * 60_000,
      })
    ),
  });

  if (providers.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        Add an AI key above to see the models you can use.
      </p>
    );
  }

  const groups = providers.flatMap((provider, index) => {
    const models = lists[index]?.data ?? [];
    return models.length > 0
      ? [
          {
            items: models.map(({ id, name }) => ({
              model: id,
              name,
              provider,
            })),
            provider,
          },
        ]
      : [];
  });

  return (
    <FieldGroup>
      {lists.map((list, index) =>
        list.isError ? (
          <div
            className="flex items-center justify-between gap-2"
            key={providers[index]}
          >
            <FieldError>{list.error.message}</FieldError>
            <Button
              onClick={async () => await list.refetch()}
              size="sm"
              variant="outline"
            >
              Try again
            </Button>
          </div>
        ) : null
      )}
      <ModelPicker
        bot={null}
        choice={defaultChoice}
        description={
          defaultChoice
            ? "Used by every bot without its own model."
            : "Choose one so your bots can start working."
        }
        groups={groups}
        label="Default model"
      />
      {WRITING_BOTS.map((bot) => {
        const own = bots.find((config) => config.bot === bot);
        return (
          <ModelPicker
            bot={bot}
            choice={
              own?.model && own.provider
                ? { model: own.model, provider: own.provider }
                : null
            }
            description={BOT_JOBS[bot]}
            groups={groups}
            key={bot}
            label={BOT_NAMES[bot]}
          />
        );
      })}
    </FieldGroup>
  );
};
