import assert from "node:assert/strict";
import { test } from "node:test";
import { deficitForDays, learnedMaintenance, maintenance, minHealthyKg, planWarnings, project, suggestMacros, type Profile } from "../lib/plan";

const man: Profile = { sex: "male", age: 30, height_cm: 180, activity: "light" };
const near = (a: number | null | undefined, b: number, by: number) => assert.ok(a != null && Math.abs(a - b) <= by, `${a} isn't ${b} ± ${by}`);
const dayN = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);

test("maintenance is Mifflin-St Jeor times activity, plus any learned adjustment", () => {
  assert.equal(maintenance(man, 90), 2585);
  assert.equal(maintenance({ ...man, sex: "female" }, 90), 2356.75);
  assert.equal(maintenance(man, 90, -100), 2485);
});

test("projection slows down as you get lighter", () => {
  assert.equal(project(man, 90, 80, 2085).days, 181);
  assert.equal(project(man, 90, 80, 2335).days, 448);
  const p = project(man, 90, 80, 2085).points;
  assert.deepEqual(p[0], { day: 0, kg: 90 });
  assert.equal(p.at(-1)!.day, 181);
  assert.ok(p[0].kg - p[30].kg > p[120].kg - p[150].kg);
});

test("a goal you'd never reach has no date, and says where you'd level off", () => {
  const p = project(man, 90, 70, 2335);
  assert.equal(p.days, null);
  near(p.levelsOffKg, 71.8, 0.05);
  assert.equal(project(man, 90, 80, 2585).days, null); // no deficit at all
  assert.equal(project(man, 90, 80, 3000).days, null); // gaining
});

test("a date gives the deficit it needs", () => {
  near(deficitForDays(man, 90, 80, 180), 501, 1);
  assert.equal(deficitForDays(man, 90, 80, 5), null); // impossible even eating nothing
});

test("real maintenance comes from what you ate and how your weight moved", () => {
  const days = Array.from({ length: 20 }, (_, i) => ({ day: dayN(i), kcal: 2000 }));
  const weighIns = [0, 7, 14, 21].map((i) => ({ day: dayN(i), kg: 90 - 0.05 * i }));
  near(learnedMaintenance(days, weighIns), 2386, 1);
  assert.equal(learnedMaintenance(days.slice(1), weighIns), null);
  assert.equal(learnedMaintenance(days, weighIns.slice(1)), null);
  assert.equal(learnedMaintenance(days, [0, 1, 2, 3].map((i) => ({ day: dayN(i), kg: 90 }))), null); // too close together
});

test("macros keep protein and share the rest", () => {
  assert.deepEqual(suggestMacros(1800, { calories: 1985, protein_g: 150, net_carbs_g: 200, fat_g: 65 }), { calories: 1800, protein_g: 150, net_carbs_g: 173, fat_g: 56 });
  assert.equal(suggestMacros(1000, { calories: 1985, protein_g: 300, net_carbs_g: 200, fat_g: 65 }).protein_g, 125); // at most half
  const empty = suggestMacros(1800, { calories: 0, protein_g: 150, net_carbs_g: 0, fat_g: 0 });
  assert.ok(empty.net_carbs_g > 0 && empty.fat_g > 0);
});

test("warns about losing too fast or eating too little", () => {
  assert.equal(planWarnings(man, 90, 2085).length, 0);
  assert.match(planWarnings(man, 90, 1400).join(), /1,500/);
  assert.match(planWarnings(man, 90, 2585 - 1100).join(), /2 pounds/);
  assert.equal(planWarnings({ ...man, sex: "female" }, 90, 1400).length, 0);
  near(minHealthyKg(180), 59.94, 0.01);
});
