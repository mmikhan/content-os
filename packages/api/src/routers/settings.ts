import { PROVIDERS, WRITING_BOTS } from "@content-os/ai/catalog";
import { KeyRejectedError, listModels } from "@content-os/ai/providers";
import { socialAccount } from "@content-os/db/schema/social";
import {
  aiCredential,
  botConfig,
  workspace as workspaceTable,
} from "@content-os/db/schema/workspace";
import { ORPCError } from "@orpc/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { ownWorkspaceProcedure, workspaceProcedure } from "../index";
import { markKeyInvalid, readKey, saveKey } from "../lib/credentials";

const provider = z.enum(PROVIDERS);
const choice = z.object({
  model: z.string().trim().min(1).max(100),
  provider,
});

export const profileInput = z.object({
  niche: z.string().trim().min(3, "Say what you post about").max(300),
  voice: z.string().trim().min(3, "Say how you want to sound").max(500),
});

const toUserError = (error: unknown) =>
  new ORPCError("BAD_REQUEST", {
    cause: error,
    message:
      error instanceof KeyRejectedError
        ? error.message
        : "Couldn't check that key right now. Try again in a minute.",
  });

export const settingsRouter = {
  get: workspaceProcedure.handler(async ({ context }) => {
    const { db, workspace } = context;
    if (!workspace || workspace.isSample) {
      return null;
    }
    const [keys, bots, accounts] = await Promise.all([
      db
        .select({
          hint: aiCredential.keyHint,
          provider: aiCredential.provider,
          status: aiCredential.status,
        })
        .from(aiCredential)
        .where(eq(aiCredential.workspaceId, workspace.id)),
      db
        .select({
          bot: botConfig.bot,
          model: botConfig.model,
          provider: botConfig.provider,
        })
        .from(botConfig)
        .where(eq(botConfig.workspaceId, workspace.id)),
      db
        .select({ handle: socialAccount.handle, status: socialAccount.status })
        .from(socialAccount)
        .where(
          and(
            eq(socialAccount.workspaceId, workspace.id),
            ne(socialAccount.status, "disconnected")
          )
        ),
    ]);
    return {
      bots,
      defaultModel: workspace.defaultModel,
      defaultProvider: workspace.defaultProvider,
      keys,
      niche: workspace.niche ?? "",
      voice: workspace.voice ?? "",
      x: { account: accounts[0] ?? null, isAvailable: context.xApp !== null },
    };
  }),

  models: ownWorkspaceProcedure
    .input(z.object({ provider }))
    .handler(async ({ context, input }) => {
      const scope = {
        ...input,
        db: context.db,
        encryptionKey: context.encryptionKey,
        workspaceId: context.workspace.id,
      };
      const apiKey = await readKey(scope);
      if (!apiKey) {
        return [];
      }
      try {
        return await listModels(input.provider, apiKey);
      } catch (error) {
        if (error instanceof KeyRejectedError) {
          await markKeyInvalid(scope);
        }
        throw toUserError(error);
      }
    }),

  removeKey: ownWorkspaceProcedure
    .input(z.object({ provider }))
    .handler(async ({ context, input }) => {
      const { id } = context.workspace;
      // Anything set to this provider would fail, so it goes back to unset.
      await context.db.transaction(async (tx) => {
        await tx
          .delete(aiCredential)
          .where(
            and(
              eq(aiCredential.workspaceId, id),
              eq(aiCredential.provider, input.provider)
            )
          );
        await tx
          .update(botConfig)
          .set({ model: null, provider: null })
          .where(
            and(
              eq(botConfig.workspaceId, id),
              eq(botConfig.provider, input.provider)
            )
          );
        await tx
          .update(workspaceTable)
          .set({ defaultModel: null, defaultProvider: null })
          .where(
            and(
              eq(workspaceTable.id, id),
              eq(workspaceTable.defaultProvider, input.provider)
            )
          );
      });
    }),

  /** Checks the key with its provider before storing it. */
  saveKey: ownWorkspaceProcedure
    .input(z.object({ apiKey: z.string().trim().min(8).max(500), provider }))
    .handler(async ({ context, input }) => {
      try {
        await listModels(input.provider, input.apiKey);
      } catch (error) {
        throw toUserError(error);
      }
      await saveKey(
        {
          db: context.db,
          encryptionKey: context.encryptionKey,
          provider: input.provider,
          workspaceId: context.workspace.id,
        },
        input.apiKey
      );
    }),

  saveProfile: ownWorkspaceProcedure
    .input(profileInput)
    .handler(async ({ context, input }) => {
      await context.db
        .update(workspaceTable)
        .set(input)
        .where(eq(workspaceTable.id, context.workspace.id));
    }),

  /** A null bot sets the default. A null choice sends a bot back to it. */
  setModel: ownWorkspaceProcedure
    .input(
      z.object({
        bot: z.enum(WRITING_BOTS).nullable(),
        choice: choice.nullable(),
      })
    )
    .handler(async ({ context, input }) => {
      const { id } = context.workspace;
      if (input.choice) {
        const [key] = await context.db
          .select({ id: aiCredential.id })
          .from(aiCredential)
          .where(
            and(
              eq(aiCredential.workspaceId, id),
              eq(aiCredential.provider, input.choice.provider)
            )
          );
        if (!key) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Add a key for this provider first.",
          });
        }
      }

      const model = input.choice?.model ?? null;
      const chosen = input.choice?.provider ?? null;
      if (input.bot) {
        await context.db
          .insert(botConfig)
          .values({
            bot: input.bot,
            model,
            provider: chosen,
            workspaceId: id,
          })
          .onConflictDoUpdate({
            set: { model, provider: chosen },
            target: [botConfig.workspaceId, botConfig.bot],
          });
        return;
      }
      await context.db
        .update(workspaceTable)
        .set({ defaultModel: model, defaultProvider: chosen })
        .where(eq(workspaceTable.id, id));
    }),
};
