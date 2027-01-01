import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { close, reset } from "./setup";
import * as core from "../../lib/core";
import type { FoodInput } from "../../lib/types";

beforeEach(reset);
after(close);

const DAY = "2026-01-10";
const dish: FoodInput = { name: "Noodles", serving_desc: "2 cups (400 g)", calories: 600, protein_g: 30, carbs_g: 60, fat_g: 25, nutrients: {}, source: "usda", source_ref: "fdc:1" };
const soda = { name: "Soda", calories: 150 };

test("a meal saves every item as an estimate", async () => {
  const saved = await core.logMeal({ day: DAY, meal: "dinner", items: [
    { food: dish, servings: 1.5, amount: "large (600 g)" }, { custom: soda, servings: 1 },
  ] });
  assert.equal(saved.length, 2);
  const d = await core.getDay(DAY);
  assert.deepEqual(d.entries.map((e) => [e.name, e.calories, e.meal, e.estimated, e.amount]), [
    ["Noodles", 900, "dinner", true, "large (600 g)"], ["Soda", 150, "dinner", true, null]]);
  assert.equal(d.estimated_kcal, 1050);
});

test("one bad item means nothing is logged", async () => {
  await assert.rejects(core.logMeal({ day: DAY, meal: "dinner", items: [{ custom: soda, servings: 1 }, { food_id: 999, servings: 1 }] }));
  await assert.rejects(core.logMeal({ day: DAY, meal: "dinner", items: [] }));
  assert.equal((await core.getDay(DAY)).entries.length, 0);
});

test("the same dish is only added to your foods once", async () => {
  for (let i = 0; i < 2; i++) await core.logMeal({ day: DAY, meal: "lunch", items: [{ food: dish, servings: 1 }] });
  assert.equal((await core.searchFoods("Noodles")).length, 1);
});

test("only estimates count as estimated", async () => {
  await core.logEntry({ day: DAY, meal: "lunch", custom: { name: "Weighed", calories: 200 } });
  await core.logEntry({ day: DAY, meal: "lunch", estimated: true, custom: soda });
  const d = await core.getDay(DAY);
  assert.equal(d.estimated_kcal, 150);
  assert.equal(d.totals.calories, 350);
});

test("a day can be marked not tracked, complete, or cleared", async () => {
  assert.equal((await core.getDay(DAY)).status, "blank");
  await core.logEntry({ day: DAY, custom: soda });
  assert.equal((await core.getDay(DAY)).status, "ask");
  await core.setDayMark(DAY, "complete");
  assert.equal((await core.getDay(DAY)).status, "counted");
  await core.setDayMark(DAY, "untracked");
  assert.deepEqual([(await core.getDay(DAY)).status, (await core.getDay(DAY)).mark], ["untracked", "untracked"]);
  await core.setDayMark(DAY, null);
  assert.equal((await core.getDay(DAY)).mark, null);
  await assert.rejects(core.setDayMark("yesterday", "complete"));
  await assert.rejects(core.setDayMark(DAY, "nonsense" as any));
});
