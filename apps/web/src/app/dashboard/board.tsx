import { hasBlanks } from "@content-os/ai/text";
import { Badge } from "@content-os/ui/components/badge";
import { Button } from "@content-os/ui/components/button";
import { cn } from "@content-os/ui/lib/utils";
import type { ReactNode } from "react";

import { FORMAT_NAMES, formatSlot, isUpcoming } from "./lib";
import type { Draft } from "./lib";
import type { DraftActions } from "./use-draft-actions";

const Column = ({
  action,
  children,
  count,
  empty,
  title,
}: {
  action?: ReactNode;
  children: ReactNode;
  count: number;
  empty: string;
  title: string;
}) => (
  <section className="flex min-w-0 flex-col gap-3">
    <header className="flex h-7 items-center gap-2 text-sm">
      <h3 className="font-medium">{title}</h3>
      <span className="text-muted-foreground tabular-nums">{count}</span>
      {action ? <div className="ml-auto">{action}</div> : null}
    </header>
    {count > 0 ? (
      <ul className="flex flex-col gap-2">{children}</ul>
    ) : (
      <p className="text-muted-foreground border border-dashed p-4 text-xs">
        {empty}
      </p>
    )}
  </section>
);

const publicationProblem = (draft: Draft) => {
  if (draft.publicationStatus === "failed") {
    return "Failed to post";
  }
  return draft.publicationStatus === "unknown" ? "Check on X" : null;
};

const DraftCard = ({
  children,
  draft,
  onOpen,
  timeZone,
}: {
  children?: ReactNode;
  draft: Draft;
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const needsReview = draft.status === "review";
  const problem = publicationProblem(draft);

  return (
    <li
      className={cn(
        "bg-card ring-foreground/10 ring-1",
        needsReview && "border-signal border-l-2"
      )}
    >
      <button
        className="hover:bg-muted/50 focus-visible:ring-ring block w-full p-3 text-left outline-none focus-visible:ring-2"
        onClick={() => onOpen(draft.id)}
        type="button"
      >
        <span className="text-muted-foreground flex justify-between gap-2 text-xs">
          <span>
            {FORMAT_NAMES[draft.format]}
            {draft.segments.length > 1 ? ` · ${draft.segments.length}` : ""}
          </span>
          {draft.scheduledFor ? (
            <span className="tabular-nums">
              {formatSlot(draft.scheduledFor, timeZone)}
            </span>
          ) : null}
        </span>
        <span className="mt-1 block text-sm font-medium text-pretty">
          {draft.title}
        </span>
        {needsReview ? (
          <span className="text-muted-foreground mt-1.5 line-clamp-3 text-sm/relaxed">
            {draft.segments[0]}
          </span>
        ) : null}
        {needsReview && hasBlanks(draft.segments) ? (
          <span className="text-signal mt-2 block text-xs">
            Fill in the [brackets]
          </span>
        ) : null}
        {problem ? (
          <Badge className="mt-2" variant="destructive">
            {problem}
          </Badge>
        ) : null}
      </button>
      {children}
    </li>
  );
};

export const ReviewQueue = ({
  actions,
  canApprove,
  drafts,
  onOpen,
  timeZone,
}: {
  actions: DraftActions;
  canApprove: boolean;
  drafts: Draft[];
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const review = drafts.filter((draft) => draft.status === "review");
  const ready = canApprove
    ? review.filter(({ segments }) => !hasBlanks(segments))
    : [];

  return (
    <Column
      action={
        ready.length > 1 ? (
          <Button
            disabled={actions.isPending}
            onClick={() => actions.approve(ready.map(({ id }) => id))}
            size="sm"
          >
            Approve all {ready.length}
          </Button>
        ) : null
      }
      count={review.length}
      empty="You're all caught up. New drafts land here for your approval."
      title="Needs review"
    >
      {review.map((draft) => (
        <DraftCard
          draft={draft}
          key={draft.id}
          onOpen={onOpen}
          timeZone={timeZone}
        >
          <div className="flex gap-2 px-3 pb-3">
            {ready.includes(draft) ? (
              <Button
                aria-label={`Approve ${draft.title}`}
                disabled={actions.isPending}
                onClick={() => actions.approve([draft.id])}
                size="sm"
              >
                Approve
              </Button>
            ) : null}
            <Button
              aria-label={`Edit ${draft.title}`}
              onClick={() => onOpen(draft.id)}
              size="sm"
              variant="outline"
            >
              Edit
            </Button>
            <Button
              aria-label={`Discard ${draft.title}`}
              disabled={actions.isPending}
              onClick={() => actions.discard(draft.id)}
              size="sm"
              variant="ghost"
            >
              Discard
            </Button>
          </div>
        </DraftCard>
      ))}
    </Column>
  );
};

export const Pipeline = ({
  canApprove,
  drafts,
  onOpen,
  timeZone,
}: {
  canApprove: boolean;
  drafts: Draft[];
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const columns = [
    {
      drafts: drafts.filter((draft) => draft.status === "writing"),
      empty: "Nothing is being written right now.",
      title: "Writing",
    },
    {
      drafts: drafts.filter(isUpcoming),
      empty: canApprove
        ? "Approve a draft to schedule it."
        : "Connecting an X account isn't available yet.",
      title: "Scheduled",
    },
    {
      drafts: drafts
        .filter((draft) => draft.publicationStatus === "published")
        .toReversed(),
      empty: "Nothing published in the last 7 days.",
      title: "Published this week",
    },
  ];

  return (
    <div className="grid gap-6 md:grid-cols-3">
      {columns.map((column) => (
        <Column
          count={column.drafts.length}
          empty={column.empty}
          key={column.title}
          title={column.title}
        >
          {column.drafts.map((draft) => (
            <DraftCard
              draft={draft}
              key={draft.id}
              onOpen={onOpen}
              timeZone={timeZone}
            />
          ))}
        </Column>
      ))}
    </div>
  );
};
