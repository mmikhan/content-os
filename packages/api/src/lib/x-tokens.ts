import type { Database } from "@content-os/db";
import { socialAccount, socialCredential } from "@content-os/db/schema/social";
import type { CredentialStore } from "@opencoredev/social-sdk";
import {
  CredentialManager,
  parseStoredCredential,
  refreshOAuthToken,
  revokeXOAuthToken,
} from "@opencoredev/social-sdk/server";
import type {
  CredentialLock,
  OAuthTokenSet,
  StoredCredential,
} from "@opencoredev/social-sdk/server";
import { and, eq, isNull, lt, or } from "drizzle-orm";

import { decryptSecret, encryptSecret } from "./secrets";

/** An X developer app: ours today, a customer's own one later. */
export interface XApp {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface XScope {
  app: XApp;
  db: Database;
  encryptionKey: string;
}

/** Works inside a transaction too. */
type Queries = Pick<Database, "delete" | "insert" | "select" | "update">;
interface Storage {
  db: Queries;
  encryptionKey: string;
}

const ownerOf = (accountId: string) => `social:${accountId}`;

const encode = (
  { encryptionKey }: Storage,
  accountId: string,
  token: StoredCredential
) =>
  encryptSecret(JSON.stringify(token), {
    encryptionKey,
    owner: ownerOf(accountId),
  });

const createStore = (storage: Storage): CredentialStore<StoredCredential> => ({
  compareAndSet: async ({ expectedRevision, key, value }) => {
    const encryptedToken = encode(storage, key, value);
    const revision = crypto.randomUUID();
    const [written] = expectedRevision
      ? await storage.db
          .update(socialCredential)
          .set({ encryptedToken, revision })
          .where(
            and(
              eq(socialCredential.socialAccountId, key),
              eq(socialCredential.revision, expectedRevision)
            )
          )
          .returning({ revision: socialCredential.revision })
      : await storage.db
          .insert(socialCredential)
          .values({ encryptedToken, revision, socialAccountId: key })
          .onConflictDoNothing()
          .returning({ revision: socialCredential.revision });
    return written
      ? { revision: written.revision, updated: true }
      : { updated: false };
  },
  delete: async (key) => {
    await storage.db
      .delete(socialCredential)
      .where(eq(socialCredential.socialAccountId, key));
  },
  deleteIfRevision: async (key, expectedRevision) => {
    const deleted = await storage.db
      .delete(socialCredential)
      .where(
        and(
          eq(socialCredential.socialAccountId, key),
          eq(socialCredential.revision, expectedRevision)
        )
      )
      .returning({ id: socialCredential.socialAccountId });
    return deleted.length > 0;
  },
  get: async (key) => {
    const [row] = await storage.db
      .select()
      .from(socialCredential)
      .where(eq(socialCredential.socialAccountId, key));
    return row
      ? {
          revision: row.revision,
          value: parseStoredCredential(
            JSON.parse(
              decryptSecret(row.encryptedToken, {
                encryptionKey: storage.encryptionKey,
                owner: ownerOf(key),
              })
            )
          ),
        }
      : undefined;
  },
});

const createLock = (db: Queries): CredentialLock => ({
  acquire: async (key, ttlMs) => {
    const now = new Date();
    const token = crypto.randomUUID();
    const leaseExpiresAt = new Date(now.getTime() + ttlMs);
    const [leased] = await db
      .update(socialCredential)
      .set({ leaseExpiresAt, leaseToken: token })
      .where(
        and(
          eq(socialCredential.socialAccountId, key),
          or(
            isNull(socialCredential.leaseExpiresAt),
            lt(socialCredential.leaseExpiresAt, now)
          )
        )
      )
      .returning({ id: socialCredential.socialAccountId });
    return leased
      ? { expiresAt: leaseExpiresAt.toISOString(), key, token }
      : undefined;
  },
  release: async ({ key, token }) => {
    await db
      .update(socialCredential)
      .set({ leaseExpiresAt: null, leaseToken: null })
      .where(
        and(
          eq(socialCredential.socialAccountId, key),
          eq(socialCredential.leaseToken, token)
        )
      );
  },
});

/** Drops fields the store doesn't know, such as the token type. */
const toCredential = ({
  accessToken,
  expiresAt,
  refreshToken,
  scopes,
}: OAuthTokenSet): StoredCredential => ({
  accessToken,
  ...(expiresAt ? { expiresAt } : {}),
  ...(refreshToken ? { refreshToken } : {}),
  ...(scopes ? { scopes } : {}),
});

/** Replaces whatever was there: a new sign-in beats every older token. */
export const saveToken = async (
  storage: Storage,
  accountId: string,
  token: OAuthTokenSet
) => {
  const values = {
    encryptedToken: encode(storage, accountId, toCredential(token)),
    leaseExpiresAt: null,
    leaseToken: null,
    revision: crypto.randomUUID(),
  };
  await storage.db
    .insert(socialCredential)
    .values({ ...values, socialAccountId: accountId })
    .onConflictDoUpdate({
      set: values,
      target: socialCredential.socialAccountId,
    });
};

export const markReconnect = async (db: Queries, accountId: string) => {
  await db
    .update(socialAccount)
    .set({ status: "reconnect_required" })
    .where(
      and(
        eq(socialAccount.id, accountId),
        eq(socialAccount.status, "connected")
      )
    );
};

/** Hands out working access tokens, refreshing them when they run out. */
export const createTokens = ({ app, ...storage }: XScope) =>
  new CredentialManager(createStore(storage), createLock(storage.db), {
    onReconnectRequired: async ({ key }) => {
      await markReconnect(storage.db, key);
    },
    refresh: async ({ credential, signal }) =>
      toCredential(
        await refreshOAuthToken("x", { ...app, signal }, credential)
      ),
    revoke: async ({ credential }) => {
      await revokeXOAuthToken(app, {
        token: credential.refreshToken ?? credential.accessToken,
      });
    },
  });
