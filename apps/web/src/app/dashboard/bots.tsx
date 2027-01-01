import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@content-os/ui/components/item";
import { Progress } from "@content-os/ui/components/progress";

import { BOT_NAMES, formatAgo } from "./lib";
import type { Run } from "./lib";

const ORDER: Run["status"][] = ["failed", "running", "queued", "succeeded"];

const statusText = (run: Run, now: number) => {
  if (run.status === "running") {
    return `${run.progress}%`;
  }
  if (run.status === "queued") {
    return "Queued";
  }
  const ago = formatAgo(run.createdAt, now);
  return run.status === "failed" ? `Stopped ${ago}` : ago;
};

export const Bots = ({ now, runs }: { now: number; runs: Run[] }) => {
  const sorted = runs.toSorted(
    (a, b) =>
      ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
      b.createdAt.getTime() - a.createdAt.getTime()
  );

  if (sorted.length === 0) {
    return (
      <p className="text-muted-foreground py-6 text-center text-xs">
        No bot has run yet.
      </p>
    );
  }

  return (
    <ul className="divide-y">
      {sorted.map((run) => (
        <Item className="px-0" key={run.bot} render={<li />} size="xs">
          <ItemContent>
            <ItemTitle className="w-full justify-between">
              {BOT_NAMES[run.bot]}
              <span
                className={
                  run.status === "failed"
                    ? "text-destructive font-normal"
                    : "text-muted-foreground font-normal tabular-nums"
                }
              >
                {statusText(run, now)}
              </span>
            </ItemTitle>
            <ItemDescription>
              {run.error ?? run.summary ?? run.task}
            </ItemDescription>
            {run.status === "running" ? (
              <Progress
                aria-label={`${BOT_NAMES[run.bot]} progress`}
                className="mt-1.5"
                value={run.progress}
              />
            ) : null}
          </ItemContent>
        </Item>
      ))}
    </ul>
  );
};
