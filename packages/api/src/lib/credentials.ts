import type { Provider } from "@content-os/ai/catalog";
import type { Database } from "@content-os/db";
import { aiCredential } from "@content-os/db/schema/workspace";
import { and, eq } from "drizzle-orm";

import { decryptSecret, encryptSecret } from "./secrets";

interface Scope {
  db: Database;
  encryptionKey: string;
  provider: Provider;
  workspaceId: string;
}

const ownerOf = ({ provider, workspaceId }: Scope) =>
  `${workspaceId}:${provider}`;

const matches = ({ provider, workspaceId }: Scope) =>
  and(
    eq(aiCredential.workspaceId, workspaceId),
    eq(aiCredential.provider, provider)
  );

export const saveKey = async (scope: Scope, apiKey: string) => {
  const values = {
    encryptedKey: encryptSecret(apiKey, {
      encryptionKey: scope.encryptionKey,
      owner: ownerOf(scope),
    }),
    keyHint: apiKey.slice(-4),
    status: "active" as const,
  };
  await scope.db
    .insert(aiCredential)
    .values({
      ...values,
      provider: scope.provider,
      workspaceId: scope.workspaceId,
    })
    .onConflictDoUpdate({
      set: values,
      target: [aiCredential.workspaceId, aiCredential.provider],
    });
};

/** The decrypted key, or null if there isn't a working one. */
export const readKey = async (scope: Scope) => {
  const [credential] = await scope.db
    .select()
    .from(aiCredential)
    .where(matches(scope));
  return credential?.status === "active"
    ? decryptSecret(credential.encryptedKey, {
        encryptionKey: scope.encryptionKey,
        owner: ownerOf(scope),
      })
    : null;
};

export const markKeyInvalid = async (scope: Scope) => {
  await scope.db
    .update(aiCredential)
    .set({ status: "invalid" })
    .where(matches(scope));
};
