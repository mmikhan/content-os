import {
  botRun,
  draft,
  idea,
  publication,
} from "@content-os/db/schema/content";
import { dailyMetric, socialAccount } from "@content-os/db/schema/social";
import { and, count, desc, eq, gte, inArray, ne, or } from "drizzle-orm";

import { workspaceProcedure } from "../index";
import { dayIn } from "../lib/slots";
import { LATE_AFTER } from "./draft";

const DAY = 86_400_000;

export const dashboardRouter = {
  get: workspaceProcedure.handler(async ({ context }) => {
    const { db, workspace } = context;
    if (!workspace) {
      return null;
    }

    const now = Date.now();
    const weekAgo = new Date(now - 7 * DAY);
    const firstDay = dayIn(new Date(now - 29 * DAY), workspace.timezone);

    const [accounts, metrics, drafts, runs, ideas, ideasThisWeek] =
      await Promise.all([
        db
          .select({
            handle: socialAccount.handle,
            status: socialAccount.status,
          })
          .from(socialAccount)
          .where(
            and(
              eq(socialAccount.workspaceId, workspace.id),
              ne(socialAccount.status, "disconnected")
            )
          ),
        db
          .select({
            day: dailyMetric.day,
            followers: dailyMetric.followers,
            impressions: dailyMetric.impressions,
          })
          .from(dailyMetric)
          .innerJoin(
            socialAccount,
            eq(socialAccount.id, dailyMetric.socialAccountId)
          )
          .where(
            and(
              eq(socialAccount.workspaceId, workspace.id),
              gte(dailyMetric.day, firstDay)
            )
          )
          .orderBy(dailyMetric.day),
        db
          .select({
            createdAt: draft.createdAt,
            format: draft.format,
            id: draft.id,
            platformPostIds: publication.platformPostIds,
            publicationError: publication.error,
            publicationStatus: publication.status,
            scheduledFor: publication.scheduledFor,
            segments: draft.segments,
            status: draft.status,
            title: draft.title,
          })
          .from(draft)
          .leftJoin(publication, eq(publication.draftId, draft.id))
          .where(
            and(
              eq(draft.workspaceId, workspace.id),
              or(
                inArray(draft.status, ["writing", "review"]),
                gte(publication.scheduledFor, weekAgo)
              )
            )
          )
          .orderBy(publication.scheduledFor, desc(draft.createdAt)),
        db
          .selectDistinctOn([botRun.bot], {
            bot: botRun.bot,
            createdAt: botRun.createdAt,
            error: botRun.error,
            progress: botRun.progress,
            status: botRun.status,
            summary: botRun.summary,
            task: botRun.task,
          })
          .from(botRun)
          .where(eq(botRun.workspaceId, workspace.id))
          .orderBy(
            botRun.bot,
            // Work in progress first, so the page knows to keep checking.
            desc(inArray(botRun.status, ["queued", "running"])),
            desc(botRun.createdAt)
          ),
        db
          .select({
            bot: idea.bot,
            createdAt: idea.createdAt,
            detail: idea.detail,
            id: idea.id,
            kind: idea.kind,
            title: idea.title,
          })
          .from(idea)
          .where(eq(idea.workspaceId, workspace.id))
          // One run saves its ideas at the same moment, so the ID settles ties.
          .orderBy(desc(idea.createdAt), idea.id)
          .limit(30),
        db
          .select({ total: count() })
          .from(idea)
          .where(
            and(
              eq(idea.workspaceId, workspace.id),
              gte(idea.createdAt, weekAgo)
            )
          ),
      ]);

    return {
      account: accounts[0] ?? null,
      drafts: drafts.map((row) => ({
        ...row,
        isLate:
          !workspace.isSample &&
          row.publicationStatus === "scheduled" &&
          row.scheduledFor !== null &&
          row.scheduledFor.getTime() < now - LATE_AFTER,
      })),
      ideas,
      ideasThisWeek: ideasThisWeek[0]?.total ?? 0,
      metrics,
      runs,
      workspace: {
        hasModel: Boolean(workspace.defaultModel),
        isSample: workspace.isSample,
        timeZone: workspace.timezone,
      },
    };
  }),
};
