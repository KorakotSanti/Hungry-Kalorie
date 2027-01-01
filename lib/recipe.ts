// Recipe maths, shared by the builder (live preview) and the server (what gets saved).
import { roundNutrient, sumNutrients, type NutrientKey, type Nutrients } from "./nutrients";
import { round, type Ingredient, type Macros } from "./types";
import { servingSizes, toServings } from "./units";

// How many label servings an ingredient amount is.
export function ingredientServings(ing: Ingredient): number {
  return toServings(Number(ing.quantity) || 0, ing.unit ?? "serving", servingSizes(ing.serving_desc ?? ""));
}

export function amountText(ing: Ingredient): string {
  const qty = round(Number(ing.quantity) || 0, 2);
  return !ing.unit || ing.unit === "serving" ? `${qty} × ${ing.serving_desc}` : `${qty} ${ing.unit}`;
}

// Recipes built in the app carry nutrition on each ingredient. Ones Claude saves only have text.
export const isBuilt = (ingredients: Ingredient[]) => ingredients.some((i) => i.per);

// What an ingredient amount weighs, or null if we can't tell ("2 tbsp" with no grams).
export function ingredientGrams(ing: Ingredient): number | null {
  const each = servingSizes(ing.serving_desc ?? "").g;
  const servings = ing.per ? ingredientServings(ing) : 0;
  return each && servings > 0 ? each * servings : null;
}

// Everything that went in the pot, before cooking. One unknown weight = no total,
// because a partial total would make every portion look bigger than it is.
export function uncookedWeight(ingredients: Ingredient[]): { grams: number | null; missing: string[] } {
  const weights = ingredients.map(ingredientGrams);
  const missing = ingredients.filter((_, i) => weights[i] === null).map((i) => i.item);
  const total = weights.reduce<number>((sum, w) => sum + (w ?? 0), 0);
  return { grams: missing.length || !total ? null : round(total), missing };
}

export type RecipeSizing = {
  servings: number; cooked_weight_g?: number | null; serving_g?: number | null; ingredients?: Ingredient[];
};

// Weight of the whole dish: cooked if you weighed it, otherwise the uncooked ingredients.
export function dishWeight(r: RecipeSizing): { grams: number; cooked: boolean } | null {
  if (r.cooked_weight_g) return { grams: r.cooked_weight_g, cooked: true };
  const { grams } = uncookedWeight(r.ingredients ?? []);
  return grams ? { grams, cooked: false } : null;
}

// "100 g is one serving" of an 850 g pot = 8.5 servings. Otherwise it's the number you typed.
export function servingsOf(r: RecipeSizing): number {
  const dish = r.serving_g ? dishWeight(r) : null;
  return dish && r.serving_g ? dish.grams / r.serving_g : r.servings;
}

// Weight of one serving, when the weight of the dish is known.
export function gramsPerServing(r: RecipeSizing): number | null {
  if (r.serving_g) return r.serving_g;
  const dish = dishWeight(r);
  return dish && r.servings > 0 ? dish.grams / r.servings : null;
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
