import { hasBlanks, isOverLimit } from "@content-os/ai/text";
import { Badge } from "@content-os/ui/components/badge";
import { Button } from "@content-os/ui/components/button";
import { cn } from "@content-os/ui/lib/utils";
import { useDraggable, useDragOperation, useDroppable } from "@dnd-kit/react";
import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";

import { COLUMN_NAMES, dragColumnOf } from "./board-drag";
import type { DragColumn } from "./board-drag";
import { FORMAT_NAMES, formatSlot, isUpcoming } from "./lib";
import type { Draft } from "./lib";
import type { DraftActions } from "./use-draft-actions";

interface ColumnProps {
  action?: ReactNode;
  children: ReactNode;
  count: number;
  empty: string;
  title: string;
}

const Column = ({ action, children, count, empty, title }: ColumnProps) => (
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

const DropColumn = ({
  id,
  ...props
}: Omit<ColumnProps, "title"> & { id: DragColumn }) => {
  const { isDropTarget, ref } = useDroppable({
    accept: id === "review" ? "scheduled" : "review",
    id,
  });
  const { source } = useDragOperation();
  const canDrop = Boolean(source && source.type !== id);

  return (
    <div
      className={cn(
        "h-full min-w-0 outline-2 outline-offset-8 outline-transparent transition-colors outline-dashed",
        canDrop && "outline-foreground/20",
        isDropTarget && "bg-accent outline-foreground/60"
      )}
      ref={ref}
    >
      <Column {...props} title={COLUMN_NAMES[id]} />
    </div>
  );
};

const publicationProblem = (draft: Draft) => {
  if (draft.publicationStatus === "failed") {
    return "Didn't post";
  }
  if (draft.isLate) {
    return "Late";
  }
  return draft.publicationStatus === "unknown" ? "Check on X" : null;
};

const DraftCard = ({
  children,
  draft,
  isBusy,
  onOpen,
  timeZone,
}: {
  children?: ReactNode;
  draft: Draft;
  isBusy: boolean;
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const needsReview = draft.status === "review";
  const problem = publicationProblem(draft);
  const column = dragColumnOf(draft);
  const { handleRef, isDragging, ref } = useDraggable({
    data: { title: draft.title },
    disabled: !column || isBusy,
    id: draft.id,
    type: column ?? "fixed",
  });

  return (
    <li
      className={cn(
        "bg-card ring-foreground/10 relative ring-1",
        needsReview && "border-signal border-l-2",
        isDragging && "shadow-lg"
      )}
      // A card that can't move must not be announced as a disabled button.
      ref={column ? ref : undefined}
    >
      <button
        className={cn(
          "hover:bg-muted/50 focus-visible:ring-ring block w-full p-3 text-left outline-none focus-visible:ring-2",
          column && "pr-9"
        )}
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
        {needsReview && isOverLimit(draft.segments) ? (
          <span className="text-destructive mt-2 block text-xs">
            Too long for X
          </span>
        ) : null}
        {problem ? (
          <Badge className="mt-2" variant="destructive">
            {problem}
          </Badge>
        ) : null}
      </button>
      {children}
      {column ? (
        <button
          aria-label={`Move ${draft.title}`}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1.5 right-1 flex size-7 cursor-grab touch-none items-center justify-center outline-none focus-visible:ring-2"
          ref={handleRef}
          type="button"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
      ) : null}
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
    ? review.filter(
        ({ segments }) => !hasBlanks(segments) && !isOverLimit(segments)
      )
    : [];

  return (
    <DropColumn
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
      id="review"
    >
      {review.map((draft) => (
        <DraftCard
          draft={draft}
          isBusy={actions.isPending}
          key={draft.id}
          onOpen={onOpen}
          timeZone={timeZone}
        >
          <div className="flex gap-2 px-3 pb-3" data-no-drag>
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
    </DropColumn>
  );
};

export const Pipeline = ({
  canApprove,
  drafts,
  isBusy,
  onOpen,
  timeZone,
}: {
  canApprove: boolean;
  drafts: Draft[];
  isBusy: boolean;
  onOpen: (id: string) => void;
  timeZone: string;
}) => {
  const writing = drafts.filter((draft) => draft.status === "writing");
  const scheduled = drafts.filter(isUpcoming);
  const published = drafts
    .filter((draft) => draft.publicationStatus === "published")
    .toReversed();
  const renderCards = (shown: Draft[]) =>
    shown.map((draft) => (
      <DraftCard
        draft={draft}
        isBusy={isBusy}
        key={draft.id}
        onOpen={onOpen}
        timeZone={timeZone}
      />
    ));

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <Column
        count={writing.length}
        empty="Nothing is being written right now."
        title="Writing"
      >
        {renderCards(writing)}
      </Column>
      <DropColumn
        count={scheduled.length}
        empty={
          canApprove
            ? "Approve a draft or drop it here to schedule it."
            : "Connect your X account in Settings to schedule posts."
        }
        id="scheduled"
      >
        {renderCards(scheduled)}
      </DropColumn>
      <Column
        count={published.length}
        empty="Nothing published in the last 7 days."
        title="Published this week"
      >
        {renderCards(published)}
      </Column>
    </div>
  );
};
