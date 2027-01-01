import { mentionsLink } from "@content-os/ai/text";
import type { Database } from "@content-os/db";
import { draft, publication } from "@content-os/db/schema/content";
import { apiUsage, socialAccount } from "@content-os/db/schema/social";
import { workspace } from "@content-os/db/schema/workspace";
import {
  connectedAccountRef,
  createSocial,
  platformPostRef,
  SocialError,
} from "@opencoredev/social-sdk";
import type { DeliveryOutcome } from "@opencoredev/social-sdk";
import { x } from "@opencoredev/social-sdk/x";
import { and, eq, inArray, lte, sql } from "drizzle-orm";

import { createTokens, markReconnect } from "./x-tokens";
import type { XApp } from "./x-tokens";

/** X's list price per post, in millionths of a dollar. Links cost far more. */
const POST_COST = 15_000;
const LINK_POST_COST = 200_000;

const EARLY = 60_000;
const RETRY_AFTER = 60_000;

const RECONNECT = "X needs you to connect your account again.";
const GAVE_UP = "X wasn't available. Try again later.";

const MESSAGES: Record<string, string> = {
  billing_required:
    "Posting to X is paused on our side. We need to fix this, not you.",
  invalid_input: "X can't take this text. Check its length and characters.",
  missing_permission:
    "X refused this post. It may repeat a recent one, or your account may be limited.",
  rate_limited: "X is limiting how much you can post. Try again later.",
  reconnect_required: RECONNECT,
  unauthorized: RECONNECT,
};

/** Posted for sure, not posted for sure, or can't tell. */
type Attempt =
  | { kind: "posted"; postId: string }
  | { code: string; kind: "refused"; retryAfter: number | null }
  | { kind: "unclear" };

const readOutcome = (outcome: DeliveryOutcome | undefined): Attempt => {
  if (outcome?.state === "published") {
    return { kind: "posted", postId: outcome.post.postId };
  }
  if (outcome?.state === "failed") {
    const { code, retryDisposition } = outcome;
    return retryDisposition.kind === "reconcile-first"
      ? { kind: "unclear" }
      : {
          code,
          kind: "refused",
          retryAfter:
            retryDisposition.kind === "after-delay"
              ? Math.max(retryDisposition.delayMs, RETRY_AFTER)
              : null,
        };
  }
  return outcome?.state === "not-submitted"
    ? { code: "invalid_input", kind: "refused", retryAfter: null }
    : { kind: "unclear" };
};

const finish = async (
  db: Database,
  id: string,
  values: { error?: string } & (
    | { status: "failed" | "scheduled" | "unknown" }
    | { publishedAt: Date; status: "published" }
  )
) => {
  await db
    .update(publication)
    .set({ error: null, ...values })
    .where(and(eq(publication.id, id), eq(publication.status, "publishing")));
};

/** Nothing of it is on X, so it can go back to review without leaving a trace. */
export const neverSent = and(
  inArray(publication.status, ["failed", "scheduled"]),
  sql`cardinality(${publication.platformPostIds}) = 0`
);

/** For a post that kept being turned away, or whose job never started. */
export const giveUpPublishing = async (db: Database, id: string) => {
  await db
    .update(publication)
    .set({ error: GAVE_UP, status: "failed" })
    .where(and(eq(publication.id, id), eq(publication.status, "scheduled")));
};

/**
 * Sends one approved post. Claiming it first means it can't go out twice, and
 * anything that might have gone out is marked "unknown" and never resent.
 * Returns how long to wait when it's safe to try again.
 */
export const publishPost = async ({
  app,
  db,
  encryptionKey,
  isRedelivery,
  publicationId,
}: {
  app: XApp | null;
  db: Database;
  encryptionKey: string;
  isRedelivery: boolean;
  publicationId: string;
}): Promise<number | null> => {
  const [claimed] = await db
    .update(publication)
    .set({ status: "publishing" })
    .where(
      and(
        eq(publication.id, publicationId),
        eq(publication.status, "scheduled"),
        lte(publication.scheduledFor, new Date(Date.now() + EARLY))
      )
    )
    .returning();
  if (!claimed) {
    // An earlier try of this same job stopped halfway through sending.
    if (isRedelivery) {
      await finish(db, publicationId, { status: "unknown" });
    }
    return null;
  }

  const [target] = await db
    .select({
      accountId: socialAccount.id,
      accountStatus: socialAccount.status,
      isSample: workspace.isSample,
      segments: draft.segments,
      status: draft.status,
      workspaceId: workspace.id,
      xUserId: socialAccount.platformAccountId,
    })
    .from(publication)
    .innerJoin(draft, eq(draft.id, publication.draftId))
    .innerJoin(socialAccount, eq(socialAccount.id, publication.socialAccountId))
    .innerJoin(workspace, eq(workspace.id, draft.workspaceId))
    .where(eq(publication.id, publicationId));

  const postIds = [...claimed.platformPostIds];
  const fail = async (message: string) => {
    const progress =
      postIds.length > 0
        ? `Posted ${postIds.length} of ${target?.segments.length ?? 0}. `
        : "";
    await finish(db, publicationId, {
      error: `${progress}${message}`,
      status: "failed",
    });
    return null;
  };

  if (!target || target.isSample || target.status !== "approved") {
    return await fail("This post isn't approved.");
  }
  if (!app) {
    return await fail("Posting to X isn't set up on our side yet.");
  }
  if (target.accountStatus !== "connected") {
    return await fail(RECONNECT);
  }

  let accessToken: string;
  try {
    const tokens = createTokens({ app, db, encryptionKey });
    ({
      value: { accessToken },
    } = await tokens.resolve(target.accountId));
  } catch (error) {
    if (
      error instanceof SocialError &&
      error.retryDisposition.kind !== "after-delay"
    ) {
      await markReconnect(db, target.accountId);
      return await fail(RECONNECT);
    }
    // Nothing has been sent yet, so trying again is safe.
    await finish(db, publicationId, { status: "scheduled" });
    return RETRY_AFTER;
  }

  const account = connectedAccountRef({
    accountId: target.xUserId,
    backend: "default",
    platform: "x",
  });
  const social = createSocial({
    backend: x({ auth: { accessToken, userId: target.xUserId } }),
  });

  const send = async (text: string): Promise<Attempt> => {
    const parentId = postIds.at(-1);
    try {
      const { outcomes } = await social.posts.publish({
        content: { text },
        targets: [
          {
            account,
            ...(parentId
              ? {
                  replyTo: platformPostRef({
                    accountId: target.xUserId,
                    backend: "default",
                    platform: "x",
                    postId: parentId,
                  }),
                }
              : {}),
          },
        ],
      });
      return readOutcome(outcomes[0]);
    } catch (error) {
      // Thrown before anything is sent, when the SDK rejects the request.
      return error instanceof SocialError && error.code === "invalid_input"
        ? { code: error.code, kind: "refused", retryAfter: null }
        : { kind: "unclear" };
    }
  };

  // Each post replies to the one before it, so they go out one at a time. A
  // thread that stopped partway carries on after its last post.
  const sendRest = async (): Promise<number | null> => {
    const text = target.segments[postIds.length];
    if (text === undefined) {
      await finish(db, publicationId, {
        publishedAt: new Date(),
        status: "published",
      });
      return null;
    }

    const attempt = await send(text);
    if (attempt.kind === "unclear") {
      await finish(db, publicationId, { status: "unknown" });
      return null;
    }
    if (attempt.kind === "refused") {
      console.error(`Publication ${publicationId} refused: ${attempt.code}`);
      if (attempt.retryAfter !== null) {
        await finish(db, publicationId, { status: "scheduled" });
        return attempt.retryAfter;
      }
      const message = MESSAGES[attempt.code] ?? "X didn't accept this post.";
      if (message === RECONNECT) {
        await markReconnect(db, target.accountId);
      }
      return await fail(message);
    }

    postIds.push(attempt.postId);
    await db.transaction(async (tx) => {
      await tx
        .update(publication)
        .set({ platformPostIds: postIds })
        .where(eq(publication.id, publicationId));
      await tx.insert(apiUsage).values({
        customerPaid: false,
        estimatedCostMicros: mentionsLink(text) ? LINK_POST_COST : POST_COST,
        operation: "posts.publish",
        platform: "x",
        units: 1,
        workspaceId: target.workspaceId,
      });
    });
    return await sendRest();
  };

  return await sendRest();
};
