import assert from "node:assert/strict";
import { test } from "node:test";
import { regularPortion } from "../lib/portions";
import { correctQuery, matchesQuery } from "../lib/spelling";
import { dishToFood } from "../lib/usda";
import padThai from "./fixtures/pad-thai.json";

const m = (disseminationText: string, gramWeight: number, rank: number) => ({ disseminationText, gramWeight, rank });

test("dish names aren't 'corrected' into something else", () => {
  assert.equal(correctQuery("pad thai"), "pad thai");
  assert.equal(correctQuery("pho"), "pho");
  assert.equal(correctQuery("burito"), "burrito");
});

test("a result has to contain what you searched for", () => {
  assert.ok(matchesQuery("pad thai", "Pad Thai with chicken"));
  assert.ok(!matchesQuery("pad thai", 'Pizza Hut 12" Cheese Pizza, Pan Crust'));
  assert.ok(!matchesQuery("pad thai", "Thai tea"));
  assert.ok(matchesQuery("chicken burrito bowl", "Burrito bowl with chicken"));
  assert.ok(matchesQuery("spicy tuna roll", "Sushi roll, tuna")); // 3+ words: one may be missing
  assert.ok(!matchesQuery("spicy tuna roll", "Tuna, canned"));
  assert.ok(matchesQuery("tacos", "Taco with beef"));
});

test("a restaurant serving of a dish measured by the cup is two cups", () => {
  assert.deepEqual(regularPortion([m("Quantity not specified", 245, 2), m("1 cup", 245, 1)], "Ramen and Asian broth-based soups"), { label: "2 cups", grams: 490 });
});

test("other foods use USDA's own portion", () => {
  assert.deepEqual(regularPortion([m("1 cup, cooked", 158, 1)], "Rice"), { label: "1 cup, cooked", grams: 158 });
  assert.deepEqual(regularPortion([m("1 small", 99, 1), m("1 medium", 140, 2)], "Burritos and tacos"), { label: "1 medium", grams: 140 });
  assert.equal(regularPortion([m("Quantity not specified", 85, 1)], "Chicken"), null);
  assert.equal(regularPortion(undefined, undefined), null);
});

test("a USDA dish becomes one regular portion, vitamins included", () => {
  const f = dishToFood(padThai);
  assert.equal(f.serving_desc, "2 cups (400 g)");
  assert.equal(f.calories, 616); // 154 per 100 g
  assert.equal(f.nutrients!.vitamin_c_mg, 19.2);
  assert.equal(f.source_ref, "fdc:2708806");
  assert.equal(dishToFood({ ...padThai, description: "Burrito, NFS" }).name, "Burrito"); // USDA for "not further specified"
});
