import assert from "node:assert/strict";
import { test } from "node:test";
import { dayStatus } from "../lib/days";

const day = (kcal: number, entries: number, mark: "untracked" | "complete" | null = null) => dayStatus({ mark, kcal, entries, target: 1800 });

test("blank and untracked days don't count", () => {
  assert.equal(day(0, 0), "blank");
  assert.equal(day(2000, 4, "untracked"), "untracked");
  assert.equal(day(0, 0, "untracked"), "untracked");
});

test("under half the goal asks first, unless you said it was complete", () => {
  assert.equal(day(899, 2), "ask");
  assert.equal(day(900, 2), "counted");
  assert.equal(day(150, 1, "complete"), "counted");
});

test("a fasting day marked complete counts, even with nothing logged", () => assert.equal(day(0, 0, "complete"), "counted"));
