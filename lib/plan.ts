// The maths behind the calorie plan: maintenance, projection, and learning from your results.
// Weights here are always kilograms. See lib/body-units.ts for pounds and feet.
import { round, type Targets } from "./types";

// How active you are, as a multiple of what your body burns at rest.
export const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, athlete: 1.9 } as const;
export type Activity = keyof typeof ACTIVITY;
export type Profile = { sex: "male" | "female"; age: number; height_cm: number; activity: Activity };

export type SavedPlan = {
  profile: Profile;
  goal_kg: number;
  deficit: number; // kcal per day below maintenance
  adjust: number;  // what your own results added to or took off the formula; 0 = formula only
  units: "us" | "metric";
};

export const KCAL_PER_KG = 3500 / 0.45359237; // the usual 3,500 kcal per pound
const MAX_DAYS = 365 * 5;

const base = (p: Profile) => 6.25 * p.height_cm - 5 * p.age + (p.sex === "male" ? 5 : -161);

// Calories a day that keep your weight steady (Mifflin-St Jeor equation × activity).
export const maintenance = (p: Profile, kg: number, adjust = 0): number => (10 * kg + base(p)) * ACTIVITY[p.activity] + adjust;

export type Projection = { days: number | null; levelsOffKg?: number; points: { day: number; kg: number }[] };

// Eat `intake` every day: when do you reach the goal? You burn less as you get lighter, so it slows down.
export function project(p: Profile, kg: number, goalKg: number, intake: number, adjust = 0): Projection {
  const points = [{ day: 0, kg }];
  let day = 0, w = kg;
  while (w > goalKg && day < MAX_DAYS) {
    const loss = (maintenance(p, w, adjust) - intake) / KCAL_PER_KG;
    if (loss <= 0) break;
    w -= loss;
    points.push({ day: ++day, kg: w });
  }
  if (w <= goalKg) return { days: day, points };
  // Where intake equals maintenance, weight stops moving
  const levelsOffKg = ((intake - adjust) / ACTIVITY[p.activity] - base(p)) / 10;
  return { days: null, levelsOffKg: Math.min(kg, levelsOffKg), points };
}

// The deficit that reaches the goal in this many days, or null if none does.
export function deficitForDays(p: Profile, kg: number, goalKg: number, days: number, adjust = 0): number | null {
  const now = maintenance(p, kg, adjust);
  const inTime = (deficit: number) => { const d = project(p, kg, goalKg, now - deficit, adjust).days; return d !== null && d <= days; };
  if (!inTime(now)) return null;
  let lo = 0, hi = now;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    if (inTime(mid)) hi = mid; else lo = mid;
  }
  return Math.ceil(hi);
}

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

// Your real maintenance: what you ate on average, plus the energy behind the weight you lost (or gained).
// Needs enough to go on: 20 counted days and 4 weigh-ins at least two weeks apart.
export function learnedMaintenance(days: { day: string; kcal: number }[], weighIns: { day: string; kg: number }[]): number | null {
  if (days.length < 20 || weighIns.length < 4) return null;
  const xs = weighIns.map((w) => dayNumber(w.day)), ys = weighIns.map((w) => w.kg);
  if (Math.max(...xs) - Math.min(...xs) < 14) return null;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const mx = mean(xs), my = mean(ys);
  // Straight line through the weigh-ins, so one heavy morning doesn't decide it
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return Math.round(mean(days.map((d) => d.kcal)) - slope * KCAL_PER_KG);
}

// The lowest weight the plan will aim for (BMI 18.5).
export const minHealthyKg = (height_cm: number) => 18.5 * (height_cm / 100) ** 2;

export function planWarnings(p: Profile, kg: number, intake: number, adjust = 0): string[] {
  const out: string[] = [];
  const floor = p.sex === "male" ? 1500 : 1200;
  if (((maintenance(p, kg, adjust) - intake) * 7) / 3500 > 2) out.push("This means losing more than 2 pounds (0.9 kg) a week, which is faster than usually recommended.");
  if (intake < floor) out.push(`This is under ${floor.toLocaleString("en-US")} kcal a day, which is less than usually recommended. Talk to a doctor before eating this little.`);
  return out;
}

// Same protein as now (at most half the calories). Net carbs and fat keep their balance and share the rest.
export function suggestMacros(calories: number, current: Targets): Targets {
  const protein_g = Math.min(current.protein_g, Math.round(calories / 8));
  const c = current.net_carbs_g * 4, f = current.fat_g * 9;
  const carbShare = c + f > 0 ? c / (c + f) : 0.55;
  const rest = calories - protein_g * 4;
  return { calories: Math.round(calories), protein_g: round(protein_g, 0), net_carbs_g: Math.round((rest * carbShare) / 4), fat_g: Math.round((rest * (1 - carbShare)) / 9) };
}
