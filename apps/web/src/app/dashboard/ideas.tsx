"use client";

import { Badge } from "@content-os/ui/components/badge";
import { Button } from "@content-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@content-os/ui/components/dropdown-menu";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@content-os/ui/components/item";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@content-os/ui/components/toggle-group";
import { PenLine } from "lucide-react";
import { useState } from "react";

import { BOT_NAMES } from "./lib";
import type { Idea } from "./lib";
import { useStartRun } from "./use-start-run";

const KINDS: { label: string; single: string; value: Idea["kind"] }[] = [
  { label: "Ideas", single: "Idea", value: "idea" },
  { label: "Hooks", single: "Hook", value: "hook" },
  { label: "Trends", single: "Trend", value: "trend" },
  { label: "Outliers", single: "Outlier", value: "outlier" },
  { label: "Swipe file", single: "Swipe", value: "swipe" },
];

const WriteMenu = ({ idea }: { idea: Idea }) => {
  const run = useStartRun();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`Write from ${idea.title}`}
            disabled={run.isPending}
            size="sm"
            variant="outline"
          />
        }
      >
        <PenLine />
        Write
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem
          onClick={() =>
            run.mutate({
              bot: "draft_writer",
              format: "post",
              ideaId: idea.id,
            })
          }
        >
          Write a post
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            run.mutate({
              bot: "draft_writer",
              format: "thread",
              ideaId: idea.id,
            })
          }
        >
          Write a thread
        </DropdownMenuItem>
        {idea.kind === "hook" ? null : (
          <DropdownMenuItem
            onClick={() => run.mutate({ bot: "hook_lab", ideaId: idea.id })}
          >
            Find opening lines
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const GetIdeas = ({ isRunning }: { isRunning: boolean }) => {
  const run = useStartRun();
  const isBusy = isRunning || run.isPending;

  return (
    <Button
      disabled={isBusy}
      onClick={() => run.mutate({ bot: "idea_engine" })}
      size="sm"
    >
      {isBusy ? "Finding ideas…" : "Get ideas"}
    </Button>
  );
};

export const Ideas = ({
  canWrite,
  ideas,
}: {
  canWrite: boolean;
  ideas: Idea[];
}) => {
  const [filter, setFilter] = useState<string[]>([]);
  const shown =
    filter.length > 0
      ? ideas.filter(({ kind }) => filter.includes(kind))
      : ideas;

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        aria-label="Filter ideas"
        className="flex-wrap"
        onValueChange={setFilter}
        size="sm"
        spacing={1}
        value={filter}
        variant="outline"
      >
        {KINDS.map(({ label, value }) => (
          <ToggleGroupItem key={value} value={value}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {shown.length > 0 ? (
        <ul className="divide-y">
          {shown.map((idea) => (
            <Item className="px-0" key={idea.id} render={<li />} size="xs">
              <ItemContent>
                <ItemTitle className="line-clamp-2">{idea.title}</ItemTitle>
                <ItemDescription>
                  {BOT_NAMES[idea.bot]}
                  {idea.detail ? `: ${idea.detail}` : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="outline">
                  {KINDS.find(({ value }) => value === idea.kind)?.single}
                </Badge>
                {canWrite ? <WriteMenu idea={idea} /> : null}
              </ItemActions>
            </Item>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground py-6 text-center text-xs">
          {filter.length > 0
            ? "Nothing saved of this kind yet."
            : "Your bots save what they find here."}
        </p>
      )}
    </div>
  );
};
