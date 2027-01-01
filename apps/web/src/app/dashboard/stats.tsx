import { compact } from "./lib";
import type { Overview } from "./lib";

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

const change = (current: number, previous: number) => {
  if (previous <= 0) {
    return "last 7 days";
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  return `${percent >= 0 ? "Up" : "Down"} ${Math.abs(percent)}% on the 7 days before`;
};

export const Stats = ({ overview }: { overview: Overview }) => {
  const { drafts, ideasThisWeek, metrics } = overview;
  const impressions = metrics.map((metric) => metric.impressions);
  const followersAt = (daysAgo: number) =>
    metrics.at(-1 - daysAgo)?.followers ?? metrics[0]?.followers ?? 0;
  const gained = followersAt(0) - followersAt(7);
  const thisWeek = sum(impressions.slice(-7));
  const scheduled = drafts.filter(
    ({ publicationStatus }) => publicationStatus === "scheduled"
  ).length;

  const stats = [
    {
      label: "Impressions, 7 days",
      note: change(thisWeek, sum(impressions.slice(-14, -7))),
      value: compact(thisWeek),
    },
    {
      label: "New followers, 7 days",
      note: `${compact(followersAt(0))} in total`,
      value: `${gained >= 0 ? "+" : ""}${compact(gained)}`,
    },
    {
      label: "Ideas found, 7 days",
      note: "From all your research bots",
      value: compact(ideasThisWeek),
    },
    {
      label: "Posts scheduled",
      note: "Approved and waiting",
      value: compact(scheduled),
    },
  ];

  return (
    <dl className="bg-border ring-foreground/10 grid grid-cols-2 gap-px ring-1 xl:grid-cols-4">
      {stats.map(({ label, note, value }) => (
        <div className="bg-card flex flex-col gap-1 p-4" key={label}>
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="text-2xl font-semibold tracking-tight">{value}</dd>
          <dd className="text-muted-foreground text-xs">{note}</dd>
        </div>
      ))}
    </dl>
  );
};
