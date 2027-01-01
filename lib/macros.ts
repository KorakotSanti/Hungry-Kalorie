// Net carbs, macro ratios and day totals, shared by the screens and the server.
import type { Nutrients } from "./nutrients";
import { DEFAULT_TARGETS, round, type DayTotals, type Macros, type Targets } from "./types";

// Labels round fiber and carbs separately, so fiber can come out higher. Never go below 0.
// Unknown fiber: the best we can say is the total carbs.
export const netCarbs = (carbs_g: number, fiber_g?: number | null): number => Math.max(0, round(carbs_g - (fiber_g ?? 0)));

// Share of calories from each macro, in percent (4 kcal per gram of protein and carbs, 9 of fat).
export function macroShares(m: { protein_g: number; net_carbs_g: number; fat_g: number }) {
  const p = m.protein_g * 4, c = m.net_carbs_g * 4, f = m.fat_g * 9, all = p + c + f;
  return all > 0 ? { protein: (p / all) * 100, net_carbs: (c / all) * 100, fat: (f / all) * 100 } : null;
}

export function dayTotals(entries: (Macros & { nutrients: Nutrients | null })[]): { totals: DayTotals; fiber_unknown: number } {
  const t: DayTotals = { calories: 0, protein_g: 0, carbs_g: 0, net_carbs_g: 0, fat_g: 0 };
  let fiber_unknown = 0;
  for (const e of entries) {
    const fiber = e.nutrients?.fiber_g;
    if (fiber === undefined && e.carbs_g > 0) fiber_unknown++;
    t.calories += e.calories; t.protein_g += e.protein_g; t.carbs_g += e.carbs_g; t.fat_g += e.fat_g;
    t.net_carbs_g += netCarbs(e.carbs_g, fiber);
  }
  return {
    totals: {
      calories: round(t.calories, 0), protein_g: round(t.protein_g), carbs_g: round(t.carbs_g),
      net_carbs_g: round(t.net_carbs_g), fat_g: round(t.fat_g),
    },
    fiber_unknown,
  };
}

// The carb goal used to be saved as total carbs (`carbs_g`). The same number is now the net carb goal.
export function readTargets(saved?: Partial<Targets> & { carbs_g?: number }): Targets {
  const { carbs_g, ...rest } = saved ?? {};
  return { ...DEFAULT_TARGETS, ...(carbs_g === undefined ? {} : { net_carbs_g: carbs_g }), ...rest };
}
