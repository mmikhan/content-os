import assert from "node:assert/strict";
import { test } from "node:test";

import { dayIn, isTimeZone, nextFreeSlots } from "./slots";

const iso = (dates: Date[]) => dates.map((date) => date.toISOString());

const nineAm = (now: string) =>
  iso(
    nextFreeSlots({
      count: 1,
      now: new Date(now),
      taken: [],
      timeZone: "America/New_York",
    })
  );

test("starts with the next posting hour today, then rolls over", () => {
  const slots = nextFreeSlots({
    count: 3,
    now: new Date("2027-01-01T13:00:00Z"),
    taken: [],
    timeZone: "UTC",
  });
  assert.deepEqual(iso(slots), [
    "2027-01-01T15:00:00.000Z",
    "2027-01-01T19:00:00.000Z",
    "2027-01-02T09:00:00.000Z",
  ]);
});

test("skips times that are already taken", () => {
  const slots = nextFreeSlots({
    count: 1,
    now: new Date("2027-01-01T13:00:00Z"),
    taken: [new Date("2027-01-01T15:00:00Z")],
    timeZone: "UTC",
  });
  assert.deepEqual(iso(slots), ["2027-01-01T19:00:00.000Z"]);
});

test("uses the local day when it differs from the UTC day", () => {
  const now = new Date("2027-01-01T20:00:00Z");
  assert.equal(dayIn(now, "Asia/Dhaka"), "2027-01-02");
  assert.deepEqual(
    iso(nextFreeSlots({ count: 1, now, taken: [], timeZone: "Asia/Dhaka" })),
    ["2027-01-02T03:00:00.000Z"]
  );
});

test("keeps 9 AM local on both sides of a DST change", () => {
  assert.deepEqual(nineAm("2027-03-13T05:00:00Z"), [
    "2027-03-13T14:00:00.000Z",
  ]);
  assert.deepEqual(nineAm("2027-03-14T05:00:00Z"), [
    "2027-03-14T13:00:00.000Z",
  ]);
});

test("rejects unknown time zones", () => {
  assert.equal(isTimeZone("Europe/London"), true);
  assert.equal(isTimeZone("Not/AZone"), false);
});
