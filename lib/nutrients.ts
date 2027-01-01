// Every nutrient the app tracks beyond calories, protein, carbs and fat.
// Used by the USDA lookup, the food form, recipes, the day summary and Claude's tools,
// so adding a line here adds the nutrient everywhere.

type Def = {
  key: string;
  label: string;
  unit: "g" | "mg" | "mcg";
  group: "Carbs" | "Fats" | "Minerals" | "Vitamins";
  dv: number | null; // FDA Daily Value for adults (what "% DV" on a label is based on)
  usda: string[];    // USDA nutrient numbers, best match first
  labelKey?: string; // name in USDA's `labelNutrients` block
};

export const NUTRIENTS = [
  { key: "fiber_g", label: "Fiber", unit: "g", group: "Carbs", dv: 28, usda: ["291"], labelKey: "fiber" },
  { key: "sugar_g", label: "Total sugars", unit: "g", group: "Carbs", dv: null, usda: ["269", "269.3"], labelKey: "sugars" },
  { key: "added_sugar_g", label: "Added sugars", unit: "g", group: "Carbs", dv: 50, usda: ["539"], labelKey: "addedSugar" },
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g", group: "Fats", dv: 20, usda: ["606"], labelKey: "saturatedFat" },
  { key: "trans_fat_g", label: "Trans fat", unit: "g", group: "Fats", dv: null, usda: ["605"], labelKey: "transFat" },
  { key: "mono_fat_g", label: "Monounsaturated fat", unit: "g", group: "Fats", dv: null, usda: ["645"] },
  { key: "poly_fat_g", label: "Polyunsaturated fat", unit: "g", group: "Fats", dv: null, usda: ["646"] },
  { key: "cholesterol_mg", label: "Cholesterol", unit: "mg", group: "Fats", dv: 300, usda: ["601"], labelKey: "cholesterol" },
  { key: "sodium_mg", label: "Sodium", unit: "mg", group: "Minerals", dv: 2300, usda: ["307"], labelKey: "sodium" },
  { key: "potassium_mg", label: "Potassium", unit: "mg", group: "Minerals", dv: 4700, usda: ["306"], labelKey: "potassium" },
  { key: "calcium_mg", label: "Calcium", unit: "mg", group: "Minerals", dv: 1300, usda: ["301"], labelKey: "calcium" },
  { key: "iron_mg", label: "Iron", unit: "mg", group: "Minerals", dv: 18, usda: ["303"], labelKey: "iron" },
  { key: "magnesium_mg", label: "Magnesium", unit: "mg", group: "Minerals", dv: 420, usda: ["304"] },
  { key: "phosphorus_mg", label: "Phosphorus", unit: "mg", group: "Minerals", dv: 1250, usda: ["305"] },
  { key: "zinc_mg", label: "Zinc", unit: "mg", group: "Minerals", dv: 11, usda: ["309"] },
  { key: "copper_mg", label: "Copper", unit: "mg", group: "Minerals", dv: 0.9, usda: ["312"] },
  { key: "manganese_mg", label: "Manganese", unit: "mg", group: "Minerals", dv: 2.3, usda: ["315"] },
  { key: "selenium_mcg", label: "Selenium", unit: "mcg", group: "Minerals", dv: 55, usda: ["317"] },
  { key: "vitamin_a_mcg", label: "Vitamin A", unit: "mcg", group: "Vitamins", dv: 900, usda: ["320"] },
  { key: "vitamin_c_mg", label: "Vitamin C", unit: "mg", group: "Vitamins", dv: 90, usda: ["401"] },
  { key: "vitamin_d_mcg", label: "Vitamin D", unit: "mcg", group: "Vitamins", dv: 20, usda: ["328"] },
  { key: "vitamin_e_mg", label: "Vitamin E", unit: "mg", group: "Vitamins", dv: 15, usda: ["323"] },
  { key: "vitamin_k_mcg", label: "Vitamin K", unit: "mcg", group: "Vitamins", dv: 120, usda: ["430"] },
  { key: "thiamin_mg", label: "Thiamin (B1)", unit: "mg", group: "Vitamins", dv: 1.2, usda: ["404"] },
  { key: "riboflavin_mg", label: "Riboflavin (B2)", unit: "mg", group: "Vitamins", dv: 1.3, usda: ["405"] },
  { key: "niacin_mg", label: "Niacin (B3)", unit: "mg", group: "Vitamins", dv: 16, usda: ["406"] },
  { key: "vitamin_b6_mg", label: "Vitamin B6", unit: "mg", group: "Vitamins", dv: 1.7, usda: ["415"] },
  { key: "folate_mcg", label: "Folate", unit: "mcg", group: "Vitamins", dv: 400, usda: ["435", "417"] },
  { key: "vitamin_b12_mcg", label: "Vitamin B12", unit: "mcg", group: "Vitamins", dv: 2.4, usda: ["418"] },
] as const satisfies readonly Def[];

export type NutrientKey = (typeof NUTRIENTS)[number]["key"];
export type Nutrients = Partial<Record<NutrientKey, number>>;
export type NutrientDef = Def & { key: NutrientKey };
export const NUTRIENT_DEFS: readonly NutrientDef[] = NUTRIENTS;
export const NUTRIENT_GROUPS = ["Carbs", "Fats", "Minerals", "Vitamins"] as const;

// Fiber, sugar and sodium have their own columns on a food; the rest live in its `nutrients` JSON.
const OWN_COLUMN = new Set<string>(["fiber_g", "sugar_g", "sodium_mg"]);
export const EXTRA_NUTRIENTS = NUTRIENT_DEFS.filter((n) => !OWN_COLUMN.has(n.key));

// The ones shown up front when you log something.
export const HIGHLIGHTS: NutrientKey[] = ["fiber_g", "vitamin_c_mg", "iron_mg", "calcium_mg", "vitamin_a_mcg", "potassium_mg"];

// Small amounts matter here (copper is ~0.1 mg), so keep 3 decimals.
export const roundNutrient = (v: number) => Math.round(v * 1000) / 1000;

// Keeps only known nutrients with real numbers. A missing key means "unknown", never zero.
export function cleanNutrients(input: unknown, defs: readonly NutrientDef[] = NUTRIENT_DEFS): Nutrients {
  const src = (input ?? {}) as Record<string, unknown>;
  const out: Nutrients = {};
  for (const { key } of defs) {
    const v = src[key];
    if (v === null || v === undefined || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) out[key] = roundNutrient(n);
  }
  return out;
}

export type HasNutrients = { nutrients?: Nutrients | null; fiber_g?: number | null; sugar_g?: number | null; sodium_mg?: number | null };

// All known nutrients of a food or recipe, wherever they're stored.
export function allNutrients(x: HasNutrients): Nutrients {
  const out: Nutrients = { ...(x.nutrients ?? {}) };
  for (const k of ["fiber_g", "sugar_g", "sodium_mg"] as const) {
    const v = x[k];
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export function scaleNutrients(n: Nutrients, by: number): Nutrients {
  const out: Nutrients = {};
  for (const k in n) out[k as NutrientKey] = roundNutrient(n[k as NutrientKey]! * by);
  return out;
}

// `items` = how many of the added things actually reported this nutrient,
// so the UI can say when a total is incomplete.
export type NutrientTotals = Partial<Record<NutrientKey, { amount: number; items: number }>>;

export function sumNutrients(list: (Nutrients | null | undefined)[]): NutrientTotals {
  const out: NutrientTotals = {};
  for (const n of list) {
    for (const k in n ?? {}) {
      const key = k as NutrientKey;
      const t = (out[key] ??= { amount: 0, items: 0 });
      t.amount = roundNutrient(t.amount + n![key]!);
      t.items++;
    }
  }
  return out;
}
