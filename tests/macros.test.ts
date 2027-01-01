import assert from "node:assert/strict";
import { test } from "node:test";
import { dayTotals, macroShares, netCarbs, readTargets } from "../lib/macros";

test("net carbs are total carbs minus fiber", () => {
  assert.equal(netCarbs(40.7, 0), 40.7);
  assert.equal(netCarbs(11, 2), 9);
});

test("net carbs never go below zero, and unknown fiber keeps total carbs", () => {
  assert.equal(netCarbs(3, 5), 0);
  assert.equal(netCarbs(12, null), 12);
  assert.equal(netCarbs(12), 12);
});

test("macro shares are percentages of calories, not grams", () => {
  const s = macroShares({ protein_g: 30, net_carbs_g: 6.7, fat_g: 5 })!;
  assert.ok(Math.abs(s.protein - 62.6) < 0.1);
  assert.ok(Math.abs(s.net_carbs - 14) < 0.1);
  assert.ok(Math.abs(s.fat - 23.5) < 0.1);
});

test("no macros means no shares", () => {
  assert.equal(macroShares({ protein_g: 0, net_carbs_g: 0, fat_g: 0 }), null);
});

test("a day's net carbs are worked out per entry, and unknown fiber is counted", () => {
  const e = { calories: 10, protein_g: 1, fat_g: 1 };
  const t = dayTotals([
    { ...e, carbs_g: 3, nutrients: { fiber_g: 5 } }, // can't go negative and hide another entry's carbs
    { ...e, carbs_g: 20, nutrients: { fiber_g: 4 } },
    { ...e, carbs_g: 10, nutrients: null },
  ]);
  assert.equal(t.totals.net_carbs_g, 26);
  assert.equal(t.totals.carbs_g, 33);
  assert.equal(t.fiber_unknown, 1);
});

test("an older saved carb goal becomes the net carb goal", () => {
  assert.deepEqual(readTargets({ calories: 1900, protein_g: 140, carbs_g: 180, fat_g: 60 }),
    { calories: 1900, protein_g: 140, net_carbs_g: 180, fat_g: 60 });
  assert.equal(readTargets({ carbs_g: 180, net_carbs_g: 150 }).net_carbs_g, 150);
  assert.equal(readTargets(undefined).net_carbs_g, 200);
});
