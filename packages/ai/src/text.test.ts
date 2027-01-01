import assert from "node:assert/strict";
import { test } from "node:test";

import { hasBlanks, isOverLimit, mentionsLink, xLength } from "./text";

test("counts plain text by character", () => {
  assert.equal(xLength("Ship it."), 8);
  assert.equal(xLength("Curly “quotes” and — dashes"), 27);
});

test("counts every link as 23", () => {
  assert.equal(xLength("Read https://example.com/a/very/long/path?x=1"), 28);
});

test("counts emoji and CJK double", () => {
  assert.equal(xLength("👍"), 2);
  assert.equal(xLength("👨‍👩‍👧‍👦"), 2);
  assert.equal(xLength("🇧🇩"), 2);
  assert.equal(xLength("日本"), 4);
});

test("finds details the author still has to fill in", () => {
  assert.equal(hasBlanks(["We grew [number]% last month"]), true);
  assert.equal(hasBlanks(["Nothing to fill in", "Here either"]), false);
});

test("checks every post of a thread against the limit", () => {
  assert.equal(isOverLimit(["a".repeat(280), "b"]), false);
  assert.equal(isOverLimit(["a", "b".repeat(281)]), true);
});

test("spots links, with or without https", () => {
  assert.equal(mentionsLink("Read https://example.com/post"), true);
  assert.equal(mentionsLink("Try example.com today"), true);
  assert.equal(mentionsLink("No link here. Just text."), false);
});
