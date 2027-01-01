import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { draft, publication } from "@content-os/db/schema/content";
import { socialAccount } from "@content-os/db/schema/social";
import { workspace } from "@content-os/db/schema/workspace";
import {
  connectedAccountRef,
  createSocial,
  SocialError,
} from "@opencoredev/social-sdk";
import { xOAuth } from "@opencoredev/social-sdk/server";
import type { OAuthTokenSet } from "@opencoredev/social-sdk/server";
import { x } from "@opencoredev/social-sdk/x";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";

import { neverSent } from "./publish";
import { decryptSecret, encryptSecret } from "./secrets";
import { createTokens, saveToken } from "./x-tokens";
import type { XScope } from "./x-tokens";

/** Only what posting needs. `offline.access` lets us post while they're away. */
const SCOPES = ["tweet.read", "tweet.write", "users.read", "offline.access"];
export const CONNECT_MINUTES = 10;

const attemptSchema = z.object({
  expiresAt: z.number(),
  state: z.string(),
  verifier: z.string(),
});

export type ConnectResult =
  | "connected"
  | "denied"
  | "expired"
  | "failed"
  | "no-workspace"
  | "other-account";

const ownerOf = (userId: string) => `x-connect:${userId}`;

const isSame = (a: string, b: string) => {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
};

const findWorkspace = async ({ db }: XScope, userId: string) => {
  const [own] = await db
    .select({ id: workspace.id })
    .from(workspace)
    .where(and(eq(workspace.ownerId, userId), eq(workspace.isSample, false)))
    .limit(1);
  return own;
};

/**
 * Returns the X page to send the person to, and a cookie value to check when
 * they come back. The cookie is encrypted for this person, so it can't be used
 * to connect an account to someone else's workspace.
 */
export const beginConnect = async (scope: XScope, userId: string) => {
  if (!(await findWorkspace(scope, userId))) {
    return null;
  }
  const { app, encryptionKey } = scope;
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const { authorizationUrl } = await xOAuth({ ...app, scopes: SCOPES }).start({
    capabilities: [],
    codeChallenge: createHash("sha256").update(verifier).digest("base64url"),
    platforms: ["x"],
    redirectUri: app.redirectUri,
    state,
  });
  const attempt: z.infer<typeof attemptSchema> = {
    expiresAt: Date.now() + CONNECT_MINUTES * 60_000,
    state,
    verifier,
  };
  return {
    attempt: encryptSecret(JSON.stringify(attempt), {
      encryptionKey,
      owner: ownerOf(userId),
    }),
    url: authorizationUrl,
  };
};

const readAttempt = (
  { encryptionKey }: XScope,
  userId: string,
  value: string | undefined
) => {
  if (!value) {
    return null;
  }
  try {
    const attempt = attemptSchema.parse(
      JSON.parse(
        decryptSecret(value, { encryptionKey, owner: ownerOf(userId) })
      )
    );
    return attempt.expiresAt > Date.now() ? attempt : null;
  } catch {
    return null;
  }
};

const exchange = async (
  { app }: XScope,
  userId: string,
  attempt: z.infer<typeof attemptSchema>,
  search: string
) => {
  let token: OAuthTokenSet | undefined;
  const [found] = await xOAuth({
    ...app,
    credentialSink: {
      save: async (input) => {
        ({ token } = input);
        await Promise.resolve();
      },
    },
    scopes: SCOPES,
  }).complete({
    attempt: {
      backend: "default",
      capabilities: [],
      codeVerifier: attempt.verifier,
      createdAt: new Date(
        attempt.expiresAt - CONNECT_MINUTES * 60_000
      ).toISOString(),
      expiresAt: new Date(attempt.expiresAt).toISOString(),
      id: attempt.state,
      platforms: ["x"],
      principalId: userId,
      redirectUri: app.redirectUri,
      state: attempt.state,
      tenantId: userId,
    },
    // Built from our own setting, because a proxy can change the request's URL.
    callbackUrl: `${app.redirectUri}${search}`,
  });
  if (!token || !found) {
    throw new Error("X didn't return an account");
  }

  const { accountId } = found.ref;
  const profile = await createSocial({
    backend: x({ auth: { accessToken: token.accessToken, userId: accountId } }),
  }).graph.getProfile(
    connectedAccountRef({ accountId, backend: "default", platform: "x" }),
    {}
  );
  return { accountId, handle: profile.handle ?? found.displayName, token };
};

const saveAccount = async (
  scope: XScope,
  workspaceId: string,
  { accountId, handle, token }: Awaited<ReturnType<typeof exchange>>
): Promise<ConnectResult> =>
  await scope.db.transaction(async (tx) => {
    // The lock stops two sign-ins from connecting two accounts at once.
    await tx
      .select({ id: workspace.id })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .for("update");
    const [other] = await tx
      .select({ id: socialAccount.id })
      .from(socialAccount)
      .where(
        and(
          eq(socialAccount.workspaceId, workspaceId),
          ne(socialAccount.platformAccountId, accountId),
          ne(socialAccount.status, "disconnected")
        )
      )
      .limit(1);
    if (other) {
      return "other-account";
    }
    const values = { handle, status: "connected" as const };
    const [saved] = await tx
      .insert(socialAccount)
      .values({
        ...values,
        platform: "x",
        platformAccountId: accountId,
        workspaceId,
      })
      .onConflictDoUpdate({
        set: values,
        target: [
          socialAccount.workspaceId,
          socialAccount.platform,
          socialAccount.platformAccountId,
        ],
      })
      .returning({ id: socialAccount.id });
    if (!saved) {
      throw new Error("The X account wasn't saved");
    }
    await saveToken(
      { db: tx, encryptionKey: scope.encryptionKey },
      saved.id,
      token
    );
    return "connected";
  });

/** Handles the person coming back from X. Never throws: the result is shown. */
export const finishConnect = async (
  scope: XScope,
  {
    attempt: value,
    search,
    userId,
  }: { attempt: string | undefined; search: string; userId: string }
): Promise<ConnectResult> => {
  const attempt = readAttempt(scope, userId, value);
  const state = new URLSearchParams(search).get("state");
  if (!attempt || !state || !isSame(attempt.state, state)) {
    return "expired";
  }
  const own = await findWorkspace(scope, userId);
  if (!own) {
    return "no-workspace";
  }
  try {
    return await saveAccount(
      scope,
      own.id,
      await exchange(scope, userId, attempt, search)
    );
  } catch (error) {
    if (error instanceof SocialError) {
      if (error.code === "cancelled") {
        return "denied";
      }
      // The SDK keeps tokens out of its codes. The full error might hold one.
      console.error(`Connecting X failed: ${error.code}`);
    } else {
      console.error("Connecting X failed");
    }
    return "failed";
  }
};

/**
 * Forgets the account. Posts that haven't gone out return to review, because
 * nothing can send them any more.
 */
export const disconnectAccount = async (
  {
    app,
    db,
    encryptionKey,
  }: Omit<XScope, "app"> & { app: XScope["app"] | null },
  workspaceId: string
) => {
  const accountId = await db.transaction(async (tx) => {
    const [account] = await tx
      .update(socialAccount)
      .set({ status: "disconnected" })
      .where(
        and(
          eq(socialAccount.workspaceId, workspaceId),
          ne(socialAccount.status, "disconnected")
        )
      )
      .returning({ id: socialAccount.id });
    if (!account) {
      return null;
    }
    const removed = await tx
      .delete(publication)
      .where(and(eq(publication.socialAccountId, account.id), neverSent))
      .returning({ draftId: publication.draftId });
    if (removed.length > 0) {
      await tx
        .update(draft)
        .set({ status: "review" })
        .where(
          inArray(
            draft.id,
            removed.map(({ draftId }) => draftId)
          )
        );
    }
    return account.id;
  });
  if (!accountId || !app) {
    return;
  }

  const tokens = createTokens({ app, db, encryptionKey });
  try {
    await tokens.revoke(accountId);
  } catch {
    // X may already have cancelled it. Ours goes either way.
    console.error("X didn't confirm that access was removed");
    await tokens.delete(accountId);
  }
};
