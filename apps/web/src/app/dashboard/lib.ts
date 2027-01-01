import type { client } from "@/utils/orpc";

export type Overview = NonNullable<
  Awaited<ReturnType<typeof client.dashboard.get>>
>;
export type Draft = Overview["drafts"][number];
export type Run = Overview["runs"][number];
export type Idea = Overview["ideas"][number];

export const BOT_NAMES: Record<Run["bot"], string> = {
  analytics: "Analytics",
  competitor_watch: "Competitor Watch",
  draft_writer: "Draft Writer",
  hook_lab: "Hook Lab",
  idea_engine: "Idea Engine",
  niche_research: "Niche Research",
  outlier_research: "Outlier Research",
  trend_radar: "Trend Radar",
};

export const FORMAT_NAMES: Record<Draft["format"], string> = {
  article: "Article",
  graphic: "Graphic",
  post: "Post",
  quote: "Quote",
  thread: "Thread",
  video: "Video",
};

const DAY = 86_400_000;

/** The calendar day in a time zone, as `YYYY-MM-DD`. */
export const dayKey = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(date);

export const addDays = (key: string, days: number) =>
  new Date(Date.parse(key) + days * DAY).toISOString().slice(0, 10);

/** Formats a `YYYY-MM-DD` key, which already has its time zone applied. */
export const formatDay = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(
    Date.parse(key)
  );

export const formatTime = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(date);

export const formatSlot = (date: Date, timeZone: string) =>
  `${formatDay(dayKey(date, timeZone), { weekday: "short" })}, ${formatTime(date, timeZone)}`;

export const formatAgo = (date: Date, now: number) => {
  const minutes = Math.max(0, Math.round((now - date.getTime()) / 60_000));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
};

export const compact = (value: number) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    notation: value >= 10_000 ? "compact" : "standard",
  }).format(value);

export const isUpcoming = (draft: Draft) =>
  draft.status === "approved" && draft.publicationStatus !== "published";
