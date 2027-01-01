import { cn } from "@content-os/ui/lib/utils";

import {
  addDays,
  dayKey,
  FORMAT_NAMES,
  formatDay,
  formatTime,
  isUpcoming,
} from "./lib";
import type { Draft } from "./lib";

export const Week = ({
  drafts,
  now,
  onOpen,
  timeZone,
}: {
  drafts: Draft[];
  now: number;
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const today = dayKey(new Date(now), timeZone);
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index));
  const upcoming = drafts.filter(isUpcoming);

  return (
    <ol className="bg-border ring-foreground/10 grid gap-px ring-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
      {days.map((day) => {
        const posts = upcoming.filter(
          ({ scheduledFor }) =>
            scheduledFor && dayKey(scheduledFor, timeZone) === day
        );
        return (
          <li className="bg-card flex flex-col gap-2 p-3 xl:min-h-36" key={day}>
            <h3
              className={cn(
                "text-xs",
                day === today ? "font-medium" : "text-muted-foreground"
              )}
            >
              {day === today
                ? "Today"
                : `${formatDay(day, { weekday: "short" })} ${formatDay(day, { day: "numeric" })}`}
            </h3>
            {posts.map((draft) => (
              <button
                className="bg-muted hover:bg-accent focus-visible:ring-ring p-2 text-left text-xs outline-none focus-visible:ring-2"
                key={draft.id}
                onClick={() => onOpen(draft.id)}
                type="button"
              >
                <span className="text-muted-foreground block tabular-nums">
                  {draft.scheduledFor
                    ? formatTime(draft.scheduledFor, timeZone)
                    : null}{" "}
                  · {FORMAT_NAMES[draft.format]}
                </span>
                <span className="mt-0.5 block font-medium text-pretty">
                  {draft.title}
                </span>
              </button>
            ))}
          </li>
        );
      })}
    </ol>
  );
};
