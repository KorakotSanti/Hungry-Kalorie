import assert from "node:assert/strict";
import { test } from "node:test";
import { dishWeight, gramsPerServing, ingredientGrams, servingsOf, uncookedWeight } from "../lib/recipe";
import type { Ingredient } from "../lib/types";

const per = { calories: 100, protein_g: 1, carbs_g: 1, fat_g: 1, nutrients: {} };
const ing = (quantity: number, unit: Ingredient["unit"], serving_desc: string, item = "Food"): Ingredient =>
  ({ item, quantity, unit, serving_desc, per });
const grams = (n: number) => ing(n, "g", "100 g");

test("ingredient weight from grams, ounces, servings and volume", () => {
  assert.equal(ingredientGrams(grams(45)), 45);
  assert.equal(ingredientGrams(ing(2, "serving", "1/4 cup (45 g)")), 90);
  assert.ok(Math.abs(ingredientGrams(ing(2, "oz", "100 g"))! - 56.7) < 0.01);
  assert.ok(Math.abs(ingredientGrams(ing(1, "tbsp", "2 tbsp (30 g)"))! - 15) < 0.01);
});

test("ingredient weight is unknown without grams, an amount or nutrition", () => {
  assert.equal(ingredientGrams(ing(1, "serving", "2 tbsp")), null);
  assert.equal(ingredientGrams(grams(0)), null);
  assert.equal(ingredientGrams({ item: "Salt", amount: "1 pinch" }), null);
});

test("uncooked weight adds up every ingredient", () => {
  assert.deepEqual(uncookedWeight([grams(45), grams(36)]), { grams: 81, missing: [] });
});

test("one unknown weight means no total, and says which", () => {
  assert.deepEqual(uncookedWeight([grams(45), ing(1, "serving", "2 tbsp", "Olive oil")]), { grams: null, missing: ["Olive oil"] });
  assert.deepEqual(uncookedWeight([]), { grams: null, missing: [] });
});

test("cooked weight wins over uncooked", () => {
  assert.deepEqual(dishWeight({ servings: 6, cooked_weight_g: 695, ingredients: [grams(305)] }), { grams: 695, cooked: true });
  assert.deepEqual(dishWeight({ servings: 6, cooked_weight_g: null, ingredients: [grams(305)] }), { grams: 305, cooked: false });
  assert.equal(dishWeight({ servings: 6 }), null);
});

test("servings and serving weight work from uncooked weight", () => {
  assert.equal(servingsOf({ servings: 4, serving_g: 100, ingredients: [grams(300)] }), 3);
  assert.equal(gramsPerServing({ servings: 1, ingredients: [grams(140)] }), 140);
  assert.equal(gramsPerServing({ servings: 2, ingredients: [] }), null);
});
