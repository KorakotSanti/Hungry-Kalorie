// Recipe maths, shared by the builder (live preview) and the server (what gets saved).
import { roundNutrient, sumNutrients, type NutrientKey, type Nutrients } from "./nutrients";
import { round, type Ingredient, type Macros } from "./types";

export const G_PER_OZ = 28.3495;

// Pulls the metric size out of a serving description: "2/3 cup (55 g)" → 55 g.
export function servingSize(desc: string): { size: number; unit: "g" | "ml" } | null {
  const m = [...desc.matchAll(/(\d+(?:\.\d+)?)\s*(grams?|g|ml)\b/gi)].pop();
  const size = m ? Number(m[1]) : 0;
  return m && size > 0 ? { size, unit: m[2].toLowerCase() === "ml" ? "ml" : "g" } : null;
}

export type IngredientUnit = "g" | "oz" | "ml" | "serving";

export function unitsFor(serving_desc: string): IngredientUnit[] {
  const s = servingSize(serving_desc);
  return !s ? ["serving"] : s.unit === "ml" ? ["ml", "serving"] : ["g", "oz", "serving"];
}

// How many label servings an ingredient amount is.
export function ingredientServings(ing: Ingredient): number {
  const qty = Number(ing.quantity) || 0;
  if (!ing.unit || ing.unit === "serving") return qty;
  const s = servingSize(ing.serving_desc ?? "");
  if (!s) return 0;
  return (ing.unit === "oz" ? qty * G_PER_OZ : qty) / s.size;
}

export function amountText(ing: Ingredient): string {
  const qty = round(Number(ing.quantity) || 0, 2);
  return ing.unit === "serving" ? `${qty} × ${ing.serving_desc}` : `${qty} ${ing.unit}`;
}

// Recipes built in the app carry nutrition on each ingredient. Ones Claude saves only have text.
export const isBuilt = (ingredients: Ingredient[]) => ingredients.some((i) => i.per);

export type RecipeSizing = { servings: number; cooked_weight_g?: number | null; serving_g?: number | null };

// "100 g is one serving" of an 850 g pot = 8.5 servings. Otherwise it's the number you typed.
export function servingsOf(r: RecipeSizing): number {
  return r.serving_g && r.cooked_weight_g ? r.cooked_weight_g / r.serving_g : r.servings;
}

// Weight of one serving, when the cooked weight is known.
export function gramsPerServing(r: RecipeSizing): number | null {
  if (r.serving_g) return r.serving_g;
  return r.cooked_weight_g && r.servings > 0 ? r.cooked_weight_g / r.servings : null;
}

export type Nutrition = Macros & { nutrients: Nutrients };

export function recipeTotals(ingredients: Ingredient[]): Nutrition {
  const t: Nutrition = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, nutrients: {} };
  const scaled: Nutrients[] = [];
  for (const ing of ingredients) {
    if (!ing.per) continue;
    const by = ingredientServings(ing);
    t.calories += ing.per.calories * by;
    t.protein_g += ing.per.protein_g * by;
    t.carbs_g += ing.per.carbs_g * by;
    t.fat_g += ing.per.fat_g * by;
    const n: Nutrients = {};
    for (const k in ing.per.nutrients) n[k as NutrientKey] = ing.per.nutrients[k as NutrientKey]! * by;
    scaled.push(n);
  }
  for (const [k, v] of Object.entries(sumNutrients(scaled))) t.nutrients[k as NutrientKey] = v.amount;
  return t;
}

export function perServing(total: Nutrition, servings: number): Nutrition {
  const by = servings > 0 ? 1 / servings : 0;
  const nutrients: Nutrients = {};
  for (const k in total.nutrients) nutrients[k as NutrientKey] = roundNutrient(total.nutrients[k as NutrientKey]! * by);
  return {
    calories: round(total.calories * by), protein_g: round(total.protein_g * by),
    carbs_g: round(total.carbs_g * by), fat_g: round(total.fat_g * by), nutrients,
  };
}
