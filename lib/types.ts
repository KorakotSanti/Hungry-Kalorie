// Shared types + small helpers (safe to import in the browser too).
import type { Nutrients, NutrientTotals } from "./nutrients";
import type { DayMark, DayStatus } from "./days";
import type { Unit } from "./units";

export type Meal = "breakfast" | "lunch" | "dinner" | "snack";
export const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];

export type Macros = { calories: number; protein_g: number; carbs_g: number; fat_g: number };

export type FoodInput = Macros & {
  name: string;
  brand?: string | null;
  barcode?: string | null;
  serving_desc: string;
  fiber_g?: number | null;
  sugar_g?: number | null;
  sodium_mg?: number | null;
  // Everything else (vitamins, minerals, fat types). null = saved before these were tracked.
  nutrients?: Nutrients | null;
  source: "usda" | "label" | "manual";
  source_ref?: string | null;
};

export type Food = FoodInput & { id: number; created_at: string; updated_at: string };

export type Ingredient = {
  item: string;
  amount?: string;
  // Set when added in the recipe builder. `per` is a copy of the food's nutrition for one
  // `serving_desc`, so editing or deleting that food later doesn't change the recipe.
  quantity?: number;
  unit?: Unit;
  serving_desc?: string;
  per?: Macros & { nutrients: Nutrients };
};

export type RecipeInput = Macros & {
  name: string;
  servings: number;
  ingredients: Ingredient[];
  instructions?: string | null;
  source_url?: string | null;
  notes?: string | null;
  fiber_g?: number | null;
  nutrients?: Nutrients | null; // per serving
  cooked_weight_g?: number | null; // weight of the whole finished dish; null = use the uncooked ingredients
  serving_g?: number | null; // set when serving size is chosen by weight ("100 g each")
};

export type Recipe = RecipeInput & { id: number; created_at: string };

export type LogEntry = Macros & {
  id: number;
  day: string;
  meal: Meal;
  food_id: number | null;
  recipe_id: number | null;
  name: string;
  servings: number;
  amount: string | null; // what was typed, e.g. "6 oz"; null = plain servings
  nutrients: Nutrients | null; // totals for this entry; null = not recorded
  estimated: boolean; // a rough guess, e.g. eating out
  created_at: string;
};

export type Targets = { calories: number; protein_g: number; net_carbs_g: number; fat_g: number };
export const DEFAULT_TARGETS: Targets = { calories: 2000, protein_g: 150, net_carbs_g: 200, fat_g: 65 };

export type DayTotals = Macros & { net_carbs_g: number };

// One day of the diary, as /api/day returns it.
export type Day = {
  day: string;
  entries: LogEntry[];
  totals: DayTotals;
  fiber_unknown: number; // entries with carbs but no fiber value, so their net carbs may be too high
  nutrients: NutrientTotals;
  targets: Targets;
  remaining: Targets;
  estimated_kcal: number; // part of the total that came from estimates
  mark: DayMark;
  status: DayStatus;
};

// "0 12345 67890 5" and "0012345678905" are the same product (UPC-A vs EAN-13 vs GTIN-14).
export function normalizeBarcode(code: string): string {
  return String(code).replace(/\D/g, "").replace(/^0+/, "");
}

export function round(n: number, places = 1): number {
  const f = 10 ** places;
  return Math.round((Number(n) || 0) * f) / f;
}

export function todayIn(tz = "America/Los_Angeles", d = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
