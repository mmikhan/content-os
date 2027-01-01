import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { user } from "./auth";
import { socialAccount, sourcePost } from "./social";
import { aiProviderEnum, botEnum, workspace } from "./workspace";

export const botRunStatusEnum = pgEnum("bot_run_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
]);

export const ideaKindEnum = pgEnum("idea_kind", [
  "idea",
  "hook",
  "trend",
  "outlier",
  "swipe",
]);

export const draftFormatEnum = pgEnum("draft_format", [
  "post",
  "thread",
  "article",
  "quote",
  "graphic",
  "video",
]);

export const draftStatusEnum = pgEnum("draft_status", [
  "writing",
  "review",
  "approved",
  "discarded",
]);

/** "unknown" is a post that may or may not have gone out. Never retry it. */
export const publicationStatusEnum = pgEnum("publication_status", [
  "scheduled",
  "publishing",
  "published",
  "unknown",
  "failed",
]);

export const botRun = pgTable(
  "bot_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    bot: botEnum("bot").notNull(),
    status: botRunStatusEnum("status").default("queued").notNull(),
    task: text("task").notNull(),
    /** What the run found, in one line. Set when it succeeds. */
    summary: text("summary"),
    error: text("error"),
    /** 0 to 100. */
    progress: integer("progress").default(0).notNull(),
    /** What Hook Lab or Draft Writer is working from. */
    ideaId: uuid("idea_id").references((): AnyPgColumn => idea.id, {
      onDelete: "cascade",
    }),
    /** The draft being written. */
    draftId: uuid("draft_id").references((): AnyPgColumn => draft.id, {
      onDelete: "set null",
    }),
    /** Recorded per run so people can see what they paid their provider for. */
    provider: aiProviderEnum("provider"),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("bot_run_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt
    ),
    index("bot_run_idea_idx").on(table.ideaId),
    index("bot_run_draft_idx").on(table.draftId),
    // A double click must not pay for the same work twice.
    uniqueIndex("bot_run_one_active_idx")
      .on(
        table.workspaceId,
        table.bot,
        sql`coalesce(${table.ideaId}, ${table.workspaceId})`
      )
      .where(sql`${table.status} in ('queued', 'running')`),
    check("bot_run_progress_range", sql`${table.progress} between 0 and 100`),
  ]
);

export const idea = pgTable(
  "idea",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    bot: botEnum("bot").notNull(),
    kind: ideaKindEnum("kind").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    sourcePostId: uuid("source_post_id").references(() => sourcePost.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idea_workspace_created_idx").on(table.workspaceId, table.createdAt),
    index("idea_source_post_idx").on(table.sourcePostId),
  ]
);

export const draft = pgTable(
  "draft",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    ideaId: uuid("idea_id").references(() => idea.id, { onDelete: "set null" }),
    format: draftFormatEnum("format").notNull(),
    status: draftStatusEnum("status").default("writing").notNull(),
    title: text("title").notNull(),
    /** One entry per post: a thread has several, everything else has one. */
    segments: jsonb("segments").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("draft_workspace_status_idx").on(table.workspaceId, table.status),
    index("draft_idea_idx").on(table.ideaId),
  ]
);

/**
 * Permission to publish without review until `endsAt`. Check it again right
 * before each post goes out, not only when the post is scheduled.
 */
export const autoPostGrant = pgTable(
  "auto_post_grant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    socialAccountId: uuid("social_account_id")
      .notNull()
      .references(() => socialAccount.id, { onDelete: "cascade" }),
    grantedBy: text("granted_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    allowedFormats: draftFormatEnum("allowed_formats").array().notNull(),
    maxPerDay: integer("max_per_day").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("auto_post_grant_account_ends_idx").on(
      table.socialAccountId,
      table.endsAt
    ),
    index("auto_post_grant_granted_by_idx").on(table.grantedBy),
    check("auto_post_grant_window", sql`${table.endsAt} > ${table.startsAt}`),
    check("auto_post_grant_daily_limit", sql`${table.maxPerDay} > 0`),
  ]
);

/** One draft going to one account. The ID doubles as the idempotency key. */
export const publication = pgTable(
  "publication",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => draft.id, { onDelete: "cascade" }),
    socialAccountId: uuid("social_account_id")
      .notNull()
      .references(() => socialAccount.id, { onDelete: "cascade" }),
    status: publicationStatusEnum("status").default("scheduled").notNull(),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    /** Exactly one of these says why it may be published. */
    approvedBy: text("approved_by").references(() => user.id, {
      onDelete: "cascade",
    }),
    autoPostGrantId: uuid("auto_post_grant_id").references(
      () => autoPostGrant.id,
      { onDelete: "cascade" }
    ),
    /** One per post that went out, in order. A thread grows this as it posts. */
    platformPostIds: text("platform_post_ids").array().default([]).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("publication_draft_account_idx").on(
      table.draftId,
      table.socialAccountId
    ),
    uniqueIndex("publication_account_slot_idx").on(
      table.socialAccountId,
      table.scheduledFor
    ),
    index("publication_status_scheduled_idx").on(
      table.status,
      table.scheduledFor
    ),
    index("publication_approved_by_idx").on(table.approvedBy),
    index("publication_grant_idx").on(table.autoPostGrantId),
    check(
      "publication_one_authorization",
      sql`num_nonnulls(${table.approvedBy}, ${table.autoPostGrantId}) = 1`
    ),
  ]
);
