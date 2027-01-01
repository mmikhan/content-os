import type { Database } from "@content-os/db";
import {
  botRun,
  draft,
  idea,
  publication,
} from "@content-os/db/schema/content";
import { dailyMetric, socialAccount } from "@content-os/db/schema/social";
import { workspace } from "@content-os/db/schema/workspace";

import { dayIn, nextFreeSlots } from "./slots";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const IMPRESSIONS = [
  4100, 6200, 6400, 5300, 5200, 6900, 7800, 6700, 5300, 5800, 8100, 9800, 9500,
  8900, 10_100, 12_100, 12_600, 11_000, 9700, 10_500, 12_400, 17_600, 12_300,
  12_300, 14_200, 16_600, 16_900, 15_300, 14_700, 15_900,
];
const FOLLOWERS_GAINED = [
  6, 9, 11, 7, 8, 12, 14, 10, 7, 9, 13, 17, 15, 12, 16, 21, 22, 18, 14, 17, 20,
  41, 24, 19, 23, 28, 30, 26, 24, 27,
];
const STARTING_FOLLOWERS = 3120;

type NewDraft = Pick<
  typeof draft.$inferInsert,
  "format" | "segments" | "title"
>;

const WRITING: NewDraft[] = [
  {
    format: "article",
    segments: [],
    title: "What my first 100 users taught me",
  },
  { format: "thread", segments: [], title: "The pricing page teardown" },
];

const REVIEW: NewDraft[] = [
  {
    format: "post",
    segments: [
      "I spent two weeks on a settings page.\n\n3 people have opened it.\n\nShip the thing people asked for. Then ship the thing they'll ask for next. Settings can wait.",
    ],
    title: "Two weeks on a settings page",
  },
  {
    format: "thread",
    segments: [
      "I read every support email from our first six months.\n\nFour patterns explained almost all of them. Here's what we changed:",
      "1. People don't read empty states.\n\nWe replaced the explainer paragraph with one button that loads sample data. Setup questions nearly stopped.",
      '2. "Is this a bug?" usually means "I don\'t trust this number."\n\nWe now show where each number comes from.',
      "3. Refund requests arrive in week one.\n\nNot because the product is bad. Because nobody got to the useful part yet.",
      "4. The angriest emails came from our best users.\n\nThey cared enough to write. Three of them are now on our beta list.",
    ],
    title: "Patterns in six months of support email",
  },
  {
    format: "post",
    segments: [
      "Unpopular take: your changelog is better marketing than your blog.\n\nIt's proof you're still here, still shipping, and still listening.",
    ],
    title: "Your changelog is marketing",
  },
  {
    format: "graphic",
    segments: [
      'Where a solo founder\'s week actually goes, hour by hour.\n\n(The "building" slice is smaller than you think.)',
    ],
    title: "Where a founder's week goes",
  },
  {
    format: "post",
    segments: [
      'The best user research question I know:\n\n"What did you do right before you opened our app?"\n\nYou learn the job. Not the feature request.',
    ],
    title: "The best research question",
  },
];

const SCHEDULED: NewDraft[] = [
  {
    format: "post",
    segments: [
      "You don't need a launch. You need ten conversations.\n\nA launch tells you if people are curious. Conversations tell you if they'd pay.",
    ],
    title: "Ten conversations beat a launch",
  },
  {
    format: "thread",
    segments: [
      "We cut our onboarding from 9 steps to 3. Here's what we removed, and what we wish we'd kept:",
      "Removed: the product tour.\n\nAlmost everyone skipped it, and those who finished it weren't any more likely to stay.",
      "Wish we'd kept: asking what people came to do.\n\nWithout it we couldn't tell a bad fit from a bad first day.",
    ],
    title: "Onboarding, from 9 steps to 3",
  },
  {
    format: "video",
    segments: [
      "60 seconds: how I turn one customer call into a week of posts.",
    ],
    title: "One call, a week of posts",
  },
];

const PUBLISHED: NewDraft[] = [
  {
    format: "post",
    segments: [
      "Nobody will steal your idea.\n\nGetting anyone to care about it is the hard part.",
    ],
    title: "Nobody will steal your idea",
  },
  {
    format: "graphic",
    segments: ["Our first year of revenue, including the flat part."],
    title: "First year of revenue, charted",
  },
  {
    format: "post",
    segments: [
      "A feature isn't done when it ships.\n\nIt's done when someone uses it twice.",
    ],
    title: "Done means used twice",
  },
];

type NewIdea = Pick<
  typeof idea.$inferInsert,
  "bot" | "detail" | "kind" | "title"
>;

const IDEAS: NewIdea[] = [
  {
    bot: "niche_research",
    detail: "Asked 41 times this week, with few useful answers",
    kind: "trend",
    title: "How do you find your first ten users?",
  },
  {
    bot: "outlier_research",
    detail: "11x the author's usual views",
    kind: "outlier",
    title: "Plain revenue chart with a one-line caption",
  },
  {
    bot: "hook_lab",
    detail: "Scored highest of 12 openings for the pricing thread",
    kind: "hook",
    title: "“I raised prices and lost nobody. Here's why.”",
  },
  {
    bot: "idea_engine",
    detail: "Follows up on your best post this month",
    kind: "idea",
    title: "Features we deleted, and who noticed",
  },
  {
    bot: "competitor_watch",
    detail: "Problem, screenshot, fix, question",
    kind: "swipe",
    title: "Four-part teardown structure",
  },
  {
    bot: "trend_radar",
    detail: "Up 3x since Monday",
    kind: "trend",
    title: "Usage-based pricing for small apps",
  },
  {
    bot: "idea_engine",
    detail: "Pairs with your onboarding thread",
    kind: "idea",
    title: "The onboarding email that gets replies",
  },
];

type NewRun = Pick<
  typeof botRun.$inferInsert,
  "bot" | "error" | "progress" | "status" | "summary" | "task"
> & { minutesAgo: number };

const RUNS: NewRun[] = [
  {
    bot: "draft_writer",
    minutesAgo: 1,
    progress: 64,
    status: "running",
    task: "Writing “The pricing page teardown”",
  },
  {
    bot: "hook_lab",
    minutesAgo: 2,
    progress: 30,
    status: "running",
    task: "Testing openings for the first-users article",
  },
  {
    bot: "trend_radar",
    minutesAgo: 9,
    progress: 100,
    status: "succeeded",
    summary: "2 rising topics in your niche",
    task: "Scan trending topics",
  },
  {
    bot: "outlier_research",
    minutesAgo: 24,
    progress: 100,
    status: "succeeded",
    summary: "1 post at 11x its author's average",
    task: "Find outlier posts",
  },
  {
    bot: "niche_research",
    minutesAgo: 38,
    progress: 100,
    status: "succeeded",
    summary: "3 questions nobody answers well",
    task: "Group audience questions",
  },
  {
    bot: "idea_engine",
    minutesAgo: 52,
    progress: 100,
    status: "succeeded",
    summary: "2 new ideas from this week's research",
    task: "Turn research into ideas",
  },
  {
    bot: "competitor_watch",
    error: "One watched account is private now",
    minutesAgo: 75,
    progress: 40,
    status: "failed",
    task: "Check watched accounts",
  },
  {
    bot: "analytics",
    minutesAgo: 180,
    progress: 100,
    status: "succeeded",
    summary: "Posts with images got the most views",
    task: "Weekly performance recap",
  },
];

/**
 * Fills a new sample workspace. Rows go through the same tables as real data,
 * so every screen and action behaves as it will for a connected account.
 */
export const createSampleWorkspace = async (
  db: Database,
  { now, ownerId, timeZone }: { now: Date; ownerId: string; timeZone: string }
) => {
  const ago = (ms: number) => new Date(now.getTime() - ms);

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(workspace)
      .values({
        isSample: true,
        name: "Sample workspace",
        niche: "Building a small software product in public",
        ownerId,
        timezone: timeZone,
        voice: "Plain, direct, a little dry",
      })
      .onConflictDoNothing()
      .returning({ id: workspace.id });
    // A double click lands here: the first request already made the workspace.
    if (!created) {
      return;
    }
    const workspaceId = created.id;

    const [account] = await tx
      .insert(socialAccount)
      .values({
        handle: "sample",
        platform: "x",
        platformAccountId: "sample",
        workspaceId,
      })
      .returning({ id: socialAccount.id });
    if (!account) {
      throw new Error("Sample account was not created");
    }

    let followers = STARTING_FOLLOWERS;
    await tx.insert(dailyMetric).values(
      IMPRESSIONS.map((impressions, index) => {
        followers += FOLLOWERS_GAINED[index] ?? 0;
        return {
          day: dayIn(ago((IMPRESSIONS.length - 1 - index) * DAY), timeZone),
          followers,
          impressions,
          socialAccountId: account.id,
        };
      })
    );

    await tx.insert(idea).values(
      IDEAS.map((row, index) => ({
        ...row,
        createdAt: ago((index * 5 + 1) * HOUR),
        workspaceId,
      }))
    );

    await tx.insert(botRun).values(
      RUNS.map(({ minutesAgo, ...row }) => ({
        ...row,
        createdAt: ago(minutesAgo * MINUTE),
        finishedAt: row.status === "running" ? null : ago(minutesAgo * MINUTE),
        workspaceId,
      }))
    );

    await tx.insert(draft).values([
      ...WRITING.map((row) => ({
        ...row,
        status: "writing" as const,
        workspaceId,
      })),
      ...REVIEW.map((row, index) => ({
        ...row,
        createdAt: ago(index * HOUR),
        status: "review" as const,
        workspaceId,
      })),
    ]);

    // Leave every other slot open so approving a draft visibly fills a gap.
    const upcoming = nextFreeSlots({
      count: SCHEDULED.length * 2,
      now,
      taken: [],
      timeZone,
    }).filter((_, index) => index % 2 === 1);
    // One a day, at a posting time, over the three days before today.
    const past = nextFreeSlots({
      count: PUBLISHED.length * 4,
      now: ago((PUBLISHED.length + 1) * DAY),
      taken: [],
      timeZone,
    })
      .filter((_, index) => index % 4 === 1)
      .toReversed();
    const posts = [
      ...SCHEDULED.map((row, index) => ({
        row,
        scheduledFor: upcoming[index] ?? now,
        status: "scheduled" as const,
      })),
      ...PUBLISHED.map((row, index) => ({
        row,
        scheduledFor: past[index] ?? now,
        status: "published" as const,
      })),
    ].map((post) => ({ ...post, draftId: crypto.randomUUID() }));

    await tx.insert(draft).values(
      posts.map(({ draftId, row }) => ({
        ...row,
        id: draftId,
        status: "approved" as const,
        workspaceId,
      }))
    );
    await tx.insert(publication).values(
      posts.map(({ draftId, scheduledFor, status }) => ({
        approvedBy: ownerId,
        draftId,
        publishedAt: status === "published" ? scheduledFor : null,
        scheduledFor,
        socialAccountId: account.id,
        status,
      }))
    );
  });
};
