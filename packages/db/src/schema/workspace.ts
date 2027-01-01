import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const botEnum = pgEnum("bot", [
  "trend_radar",
  "outlier_research",
  "niche_research",
  "hook_lab",
  "competitor_watch",
  "idea_engine",
  "draft_writer",
  "analytics",
]);

export const aiProviderEnum = pgEnum("ai_provider", [
  "anthropic",
  "google",
  "openai",
  "xai",
]);

export const credentialStatusEnum = pgEnum("credential_status", [
  "active",
  "invalid",
]);

/** The tenant boundary: every content table hangs off a workspace. */
export const workspace = pgTable(
  "workspace",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Sample workspaces hold demo rows only and must never reach a platform. */
    isSample: boolean("is_sample").default(false).notNull(),
    niche: text("niche"),
    voice: text("voice"),
    timezone: text("timezone").default("UTC").notNull(),
    /** Used by every bot without its own model. Null until a key is added. */
    defaultProvider: aiProviderEnum("default_provider"),
    defaultModel: text("default_model"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("workspace_owner_idx").on(table.ownerId),
    uniqueIndex("workspace_one_sample_per_owner_idx")
      .on(table.ownerId)
      .where(sql`${table.isSample}`),
  ]
);

/** A customer's own AI key. Only ciphertext is stored. */
export const aiCredential = pgTable(
  "ai_credential",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    provider: aiProviderEnum("provider").notNull(),
    encryptedKey: text("encrypted_key").notNull(),
    /** Last characters of the key, so people can tell keys apart. */
    keyHint: text("key_hint").notNull(),
    status: credentialStatusEnum("status").default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("ai_credential_workspace_provider_idx").on(
      table.workspaceId,
      table.provider
    ),
  ]
);

/** Per-bot switches. A null model means "use the workspace default". */
export const botConfig = pgTable(
  "bot_config",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    bot: botEnum("bot").notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    provider: aiProviderEnum("provider"),
    model: text("model"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("bot_config_workspace_bot_idx").on(
      table.workspaceId,
      table.bot
    ),
    index("bot_config_bot_idx").on(table.bot),
  ]
);
