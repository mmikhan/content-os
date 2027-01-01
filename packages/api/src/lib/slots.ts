/** Posting hours used until an account has enough history to learn its own. */
export const DEFAULT_POSTING_HOURS = [9, 12, 15, 19] as const;

const DAY_MS = 86_400_000;

const offsetAt = (instant: number, timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    minute: "numeric",
    month: "numeric",
    second: "numeric",
    timeZone,
    year: "numeric",
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);

  const wallClock = Date.UTC(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second")
  );
  return wallClock - Math.floor(instant / 1000) * 1000;
};

/** The instant a wall-clock time happens in a time zone, across DST changes. */
const toInstant = (wallClock: number, timeZone: string) => {
  const guess = wallClock - offsetAt(wallClock, timeZone);
  return wallClock - offsetAt(guess, timeZone);
};

/** The calendar day in a time zone, as `YYYY-MM-DD`. */
export const dayIn = (instant: Date, timeZone: string) =>
  new Date(instant.getTime() + offsetAt(instant.getTime(), timeZone))
    .toISOString()
    .slice(0, 10);

export const isTimeZone = (value: string) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en-US", { timeZone: value }));
  } catch {
    return false;
  }
};

/** The next posting times after `now` that nothing else is using. */
export const nextFreeSlots = ({
  count,
  now,
  taken,
  timeZone,
}: {
  count: number;
  now: Date;
  taken: readonly Date[];
  timeZone: string;
}) => {
  const used = new Set(taken.map((date) => date.getTime()));
  const today = Date.parse(dayIn(now, timeZone));
  const slots: Date[] = [];

  for (let day = today; slots.length < count; day += DAY_MS) {
    for (const hour of DEFAULT_POSTING_HOURS) {
      const instant = toInstant(day + hour * 3_600_000, timeZone);
      if (
        slots.length < count &&
        instant > now.getTime() &&
        !used.has(instant)
      ) {
        slots.push(new Date(instant));
      }
    }
  }

  return slots;
};
