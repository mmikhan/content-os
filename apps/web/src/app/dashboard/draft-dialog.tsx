import { Button } from "@content-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@content-os/ui/components/dialog";

import { FORMAT_NAMES, formatSlot } from "./lib";
import type { Draft } from "./lib";
import type { DraftActions } from "./use-draft-actions";

const describe = (draft: Draft, timeZone: string) => {
  const format = FORMAT_NAMES[draft.format];
  const length =
    draft.segments.length > 1 ? `, ${draft.segments.length} posts` : "";
  if (!draft.scheduledFor) {
    return `${format}${length}`;
  }
  const verb =
    draft.publicationStatus === "published" ? "Published" : "Scheduled for";
  return `${format}${length}. ${verb} ${formatSlot(draft.scheduledFor, timeZone)}`;
};

export const DraftDialog = ({
  actions,
  draft,
  onClose,
  timeZone,
}: {
  actions: DraftActions;
  draft: Draft | undefined;
  onClose: () => void;
  timeZone: string;
}) => {
  const act = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && onClose()}>
      {draft ? (
        <DialogContent className="sm:max-w-lg">
          <DialogHeader className="pr-8">
            <DialogTitle>{draft.title}</DialogTitle>
            <DialogDescription>{describe(draft, timeZone)}</DialogDescription>
          </DialogHeader>
          <ol className="max-h-[60svh] divide-y overflow-y-auto border-y">
            {draft.segments.map((segment) => (
              <li
                className="py-4 text-sm/relaxed whitespace-pre-line"
                key={segment}
              >
                {segment}
              </li>
            ))}
            {draft.segments.length === 0 ? (
              <li className="text-muted-foreground py-4 text-sm">
                Draft Writer is still working on this one.
              </li>
            ) : null}
          </ol>
          {draft.status === "review" ? (
            <DialogFooter>
              <Button
                disabled={actions.isPending}
                onClick={() => act(() => actions.discard(draft.id))}
                variant="outline"
              >
                Discard
              </Button>
              <Button
                disabled={actions.isPending}
                onClick={() => act(() => actions.approve([draft.id]))}
              >
                Approve and schedule
              </Button>
            </DialogFooter>
          ) : null}
          {draft.publicationStatus === "scheduled" ? (
            <DialogFooter>
              <Button
                disabled={actions.isPending}
                onClick={() => act(() => actions.unschedule(draft.id))}
                variant="outline"
              >
                Move back to review
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      ) : null}
    </Dialog>
  );
};
