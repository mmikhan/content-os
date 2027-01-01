import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { workspace } from "./workspace";

export const platformEnum = pgEnum("platform", ["x"]);

export const accountStatusEnum = pgEnum("social_account_status", [
  "connected",
  "reconnect_required",
  "disconnected",
]);

/**
 * A customer's own developer app ("bring your own X app"). Accounts without one
 * use the app we operate, and we carry the API cost.
 */
export const platformApp = pgTable(
  "platform_app",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    platform: platformEnum("platform").notNull(),
    clientId: text("client_id").notNull(),
    encryptedClientSecret: text("encrypted_client_secret").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("platform_app_workspace_platform_idx").on(
      table.workspaceId,
      table.platform
    ),
  ]
);

/** A connected profile. Its OAuth tokens are in `socialCredential`. */
export const socialAccount = pgTable(
  "social_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    platform: platformEnum("platform").notNull(),
    /** Null means the account is connected through our app. */
    platformAppId: uuid("platform_app_id").references(() => platformApp.id, {
      onDelete: "restrict",
    }),
    /** The platform's stable ID. Handles can change. */
    platformAccountId: text("platform_account_id").notNull(),
    handle: text("handle").notNull(),
    status: accountStatusEnum("status").default("connected").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("social_account_workspace_account_idx").on(
      table.workspaceId,
      table.platform,
      table.platformAccountId
    ),
    index("social_account_platform_app_idx").on(table.platformAppId),
  ]
);

/**
 * OAuth tokens for a connected profile. Only ciphertext is stored. Access
 * tokens are refreshed in the background, and each refresh token works once, so
 * the lease lets one worker refresh at a time.
 */
export const socialCredential = pgTable("social_credential", {
  socialAccountId: uuid("social_account_id")
    .primaryKey()
    .references(() => socialAccount.id, { onDelete: "cascade" }),
  encryptedToken: text("encrypted_token").notNull(),
  /** Changes on every write, so a slow worker can't overwrite a newer token. */
  revision: uuid("revision").defaultRandom().notNull(),
  leaseToken: uuid("lease_token"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
});

export const competitor = pgTable(
  "competitor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    platform: platformEnum("platform").notNull(),
    handle: text("handle").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("competitor_workspace_handle_idx").on(
      table.workspaceId,
      table.platform,
      table.handle
    ),
  ]
);

/**
 * Posts read during research. A null workspace means it was read through our
 * app and may be shared; posts read through a customer's own app stay private
 * to their workspace.
 */
export const sourcePost = pgTable(
  "source_post",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => workspace.id, {
      onDelete: "cascade",
    }),
    platform: platformEnum("platform").notNull(),
    platformPostId: text("platform_post_id").notNull(),
    authorHandle: text("author_handle").notNull(),
    text: text("text").notNull(),
    metrics: jsonb("metrics").$type<Record<string, number>>().notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("source_post_scope_post_unique")
      .on(table.workspaceId, table.platform, table.platformPostId)
      .nullsNotDistinct(),
  ]
);

export const dailyMetric = pgTable(
  "daily_metric",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    socialAccountId: uuid("social_account_id")
      .notNull()
      .references(() => socialAccount.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    impressions: integer("impressions").notNull(),
    /** Total followers at the end of the day. */
    followers: integer("followers").notNull(),
  },
  (table) => [
    uniqueIndex("daily_metric_account_day_idx").on(
      table.socialAccountId,
      table.day
    ),
  ]
);

/** One row per billable platform call, for plan limits and cost reporting. */
export const apiUsage = pgTable(
  "api_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    platform: platformEnum("platform").notNull(),
    /**
     * True when the customer's own app was billed. Recorded per call so the
     * history stays right after they remove that app.
     */
    customerPaid: boolean("customer_paid").notNull(),
    operation: text("operation").notNull(),
    units: integer("units").notNull(),
    /** Millionths of a US dollar, because a single read costs under a cent. */
    estimatedCostMicros: bigint("estimated_cost_micros", {
      mode: "number",
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("api_usage_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt
    ),
  ]
);
