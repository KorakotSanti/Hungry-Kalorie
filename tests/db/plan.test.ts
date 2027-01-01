import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { close, reset } from "./setup";
import * as core from "../../lib/core";
import type { SavedPlan } from "../../lib/plan";

beforeEach(reset);
after(close);

const back = (n: number) => { const d = new Date(`${core.today()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const eat = (n: number, calories: number, estimated = false) => core.logEntry({ day: back(n), estimated, custom: { name: "Food", calories } });
const plan: SavedPlan = { profile: { sex: "male", age: 30, height_cm: 180, activity: "light" }, goal_kg: 80, deficit: 500, adjust: 0, units: "us" };

test("weighing in twice on one day keeps the newer weight", async () => {
  await core.saveWeighIn(back(1), 90);
  await core.saveWeighIn(back(1), 89.5);
  assert.deepEqual(await core.listWeighIns(), [{ day: back(1), kg: 89.5 }]);
  await core.deleteWeighIn(back(1));
  assert.deepEqual(await core.listWeighIns(), []);
});

test("impossible weigh-ins are refused", async () => {
  await assert.rejects(core.saveWeighIn(back(1), 0));
  await assert.rejects(core.saveWeighIn(back(1), NaN));
  await assert.rejects(core.saveWeighIn("soon", 80));
});

test("the last 7 days skip blank, untracked and incomplete days, and today", async () => {
  await eat(0, 5000); // today isn't over
  await eat(1, 1800); await eat(2, 2200, true);
  await eat(3, 300); // looks incomplete
  await eat(4, 3000); await core.setDayMark(back(4), "untracked");
  await eat(8, 9000); // too long ago
  const { last7 } = await core.getPlan();
  assert.deepEqual(last7, { average: 2000, counted: 2, estimated_kcal: 2200 });
});

test("no days to go on means no average, not zero", async () => {
  assert.deepEqual((await core.getPlan()).last7, { average: null, counted: 0, estimated_kcal: 0 });
  assert.equal((await core.getPlan()).plan, null);
});

test("saving a plan never changes your targets", async () => {
  const before = await core.getTargets();
  await core.savePlan(plan);
  assert.deepEqual((await core.getPlan()).plan, plan);
  assert.deepEqual(await core.getTargets(), before);
  await assert.rejects(core.savePlan({ ...plan, profile: { ...plan.profile, age: 0 } }));
  await assert.rejects(core.savePlan({ ...plan, profile: { ...plan.profile, activity: "lazy" as any } }));
});

test("real maintenance shows up after enough days and weigh-ins", async () => {
  for (let i = 1; i <= 20; i++) await eat(i, 2000);
  for (const i of [1, 8, 15, 22]) await core.saveWeighIn(back(i), 90 - 0.05 * (28 - i));
  const { learned } = await core.getPlan();
  assert.ok(Math.abs(learned! - 2386) <= 1);
});
