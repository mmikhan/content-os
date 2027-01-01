import {
  hasBlanks,
  isOverLimit,
  X_POST_LIMIT,
  xLength,
} from "@content-os/ai/text";
import { Button, buttonVariants } from "@content-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@content-os/ui/components/dialog";
import { Textarea } from "@content-os/ui/components/textarea";
import { useState } from "react";

import { FORMAT_NAMES, formatSlot } from "./lib";
import type { Draft } from "./lib";
import type { DraftActions } from "./use-draft-actions";

const MAX_POSTS = 25;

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

const PostEditor = ({
  isArticle,
  label,
  onChange,
  onRemove,
  text,
}: {
  isArticle: boolean;
  label: string;
  onChange: (text: string) => void;
  onRemove?: () => void;
  text: string;
}) => {
  const length = xLength(text);
  const isLong = !isArticle && length > X_POST_LIMIT;

  return (
    <li className="flex flex-col gap-1.5 py-4">
      <Textarea
        aria-label={label}
        className="text-sm/relaxed md:text-sm/relaxed"
        onChange={(event) => onChange(event.target.value)}
        value={text}
      />
      <div className="flex min-h-6 items-center gap-3 text-xs">
        {onRemove ? (
          <Button
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={onRemove}
            size="xs"
            variant="ghost"
          >
            Remove
          </Button>
        ) : null}
        {hasBlanks([text]) ? (
          <span className="text-signal">Fill in the [brackets]</span>
        ) : null}
        {isArticle ? null : (
          <span
            className={
              isLong
                ? "text-destructive ml-auto tabular-nums"
                : "text-muted-foreground ml-auto tabular-nums"
            }
          >
            {isLong
              ? `${length - X_POST_LIMIT} over ${X_POST_LIMIT}`
              : `${length} / ${X_POST_LIMIT}`}
          </span>
        )}
      </div>
    </li>
  );
};

const ReviewDraft = ({
  actions,
  canApprove,
  draft,
  onClose,
  timeZone,
}: {
  actions: DraftActions;
  canApprove: boolean;
  draft: Draft;
  onClose: () => void;
  timeZone: string;
}) => {
  const [posts, setPosts] = useState(() =>
    draft.segments.map((text, id) => ({ id, text }))
  );
  const [isLeaving, setIsLeaving] = useState(false);

  const segments = posts.map(({ text }) => text.trim()).filter(Boolean);
  const isChanged =
    segments.length !== draft.segments.length ||
    segments.some((text, index) => text !== draft.segments[index]?.trim());
  const canSave = segments.length > 0 && !actions.isPending;

  const save = (onSaved: () => void) => {
    if (isChanged) {
      actions.save({ id: draft.id, segments }, onSaved);
    } else {
      onSaved();
    }
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          return;
        }
        if (isChanged && !isLeaving) {
          setIsLeaving(true);
        } else {
          onClose();
        }
      }}
      open
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pr-8">
          <DialogTitle>{draft.title}</DialogTitle>
          <DialogDescription>
            {describe(draft, timeZone)}
            {canApprove
              ? ""
              : ". Connect your X account in Settings to schedule it."}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60svh] overflow-y-auto border-y px-px">
          <ol className="divide-y">
            {posts.map((post, index) => (
              <PostEditor
                isArticle={draft.format === "article"}
                key={post.id}
                label={posts.length > 1 ? `Post ${index + 1}` : "Post"}
                onChange={(text) =>
                  setPosts((current) =>
                    current.map((item) =>
                      item.id === post.id ? { ...item, text } : item
                    )
                  )
                }
                onRemove={
                  posts.length > 1
                    ? () =>
                        setPosts((current) =>
                          current.filter(({ id }) => id !== post.id)
                        )
                    : undefined
                }
                text={post.text}
              />
            ))}
          </ol>
          {draft.format === "thread" && posts.length < MAX_POSTS ? (
            <Button
              className="mb-4"
              onClick={() =>
                setPosts((current) => [
                  ...current,
                  {
                    id: Math.max(...current.map(({ id }) => id)) + 1,
                    text: "",
                  },
                ])
              }
              size="sm"
              variant="outline"
            >
              Add a post
            </Button>
          ) : null}
        </div>
        {isLeaving ? (
          <DialogFooter className="sm:items-center">
            <p className="text-sm sm:mr-auto" role="alert">
              Save your changes?
            </p>
            <Button onClick={onClose} variant="outline">
              Don&apos;t save
            </Button>
            <Button disabled={!canSave} onClick={() => save(onClose)}>
              Save
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button
              className="sm:mr-auto"
              disabled={actions.isPending}
              onClick={() => {
                actions.discard(draft.id);
                onClose();
              }}
              variant="ghost"
            >
              Discard
            </Button>
            <Button
              disabled={!(isChanged && canSave)}
              onClick={() => save(onClose)}
              variant={canApprove ? "outline" : "default"}
            >
              Save
            </Button>
            {canApprove ? (
              <Button
                disabled={
                  !canSave || hasBlanks(segments) || isOverLimit(segments)
                }
                onClick={() =>
                  save(() => {
                    actions.approve([draft.id]);
                    onClose();
                  })
                }
              >
                Approve and schedule
              </Button>
            ) : null}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
};

const PublicationProblem = ({ draft }: { draft: Draft }) => {
  const message = (() => {
    if (draft.publicationStatus === "unknown") {
      return "We lost touch with X while sending this. Look at your profile, then tell us if it's there. We won't send it again until you do.";
    }
    return draft.isLate
      ? "This should have gone out by now."
      : draft.publicationError;
  })();
  return message ? (
    <p className="text-destructive text-sm" role="alert">
      {message}
    </p>
  ) : null;
};

const PublicationActions = ({
  actions,
  draft,
  onClose,
}: {
  actions: DraftActions;
  draft: Draft;
  onClose: () => void;
}) => {
  const { isLate, platformPostIds, publicationStatus } = draft;
  const [firstPost] = platformPostIds ?? [];
  const isStopped = publicationStatus === "failed" || isLate;
  const canReturn =
    !firstPost && (publicationStatus === "scheduled" || isStopped);
  const act = (action: () => void) => () => {
    action();
    onClose();
  };

  return (
    <DialogFooter>
      {firstPost ? (
        <a
          className={buttonVariants({ variant: "outline" })}
          href={`https://x.com/i/status/${firstPost}`}
          rel="noreferrer"
          target="_blank"
        >
          View on X
        </a>
      ) : null}
      {canReturn ? (
        <Button
          disabled={actions.isPending}
          onClick={act(() => actions.unschedule(draft.id))}
          variant="outline"
        >
          Move back to review
        </Button>
      ) : null}
      {isStopped ? (
        <Button
          disabled={actions.isPending}
          onClick={act(() => actions.retry(draft.id))}
        >
          {firstPost ? "Post the rest" : "Post now"}
        </Button>
      ) : null}
      {publicationStatus === "unknown" ? (
        <>
          <Button
            disabled={actions.isPending}
            onClick={act(() => actions.confirm(draft.id, false))}
            variant="outline"
          >
            It isn&apos;t there
          </Button>
          <Button
            disabled={actions.isPending}
            onClick={act(() => actions.confirm(draft.id, true))}
          >
            It&apos;s on X
          </Button>
        </>
      ) : null}
    </DialogFooter>
  );
};

const ReadDraft = ({
  actions,
  draft,
  onClose,
  timeZone,
}: {
  actions: DraftActions;
  draft: Draft;
  onClose: () => void;
  timeZone: string;
}) => (
  <Dialog onOpenChange={(open) => !open && onClose()} open>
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
      <PublicationProblem draft={draft} />
      <PublicationActions actions={actions} draft={draft} onClose={onClose} />
    </DialogContent>
  </Dialog>
);

export const DraftDialog = ({
  canApprove,
  draft,
  ...props
}: {
  actions: DraftActions;
  canApprove: boolean;
  draft: Draft | undefined;
  onClose: () => void;
  timeZone: string;
}) => {
  if (!draft) {
    return null;
  }
  return draft.status === "review" ? (
    <ReviewDraft
      {...props}
      canApprove={canApprove}
      draft={draft}
      key={draft.id}
    />
  ) : (
    <ReadDraft {...props} draft={draft} />
  );
};
