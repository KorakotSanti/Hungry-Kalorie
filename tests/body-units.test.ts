import assert from "node:assert/strict";
import { test } from "node:test";
import { cmToFeet, convertWeight, feetToCm, kgToShown, shownToKg } from "../lib/body-units";

test("feet, inches and pounds convert both ways", () => {
  assert.equal(feetToCm(5, 11), 180.34);
  assert.deepEqual(cmToFeet(180.34), { feet: 5, inches: 11 });
  assert.deepEqual(cmToFeet(182.8), { feet: 6, inches: 0 }); // never "5 ft 12 in"
  assert.ok(Math.abs(shownToKg(200, "us") - 90.718) < 0.001);
  assert.equal(kgToShown(shownToKg(200, "us"), "us"), 200);
  assert.equal(kgToShown(shownToKg(183.4, "us"), "us"), 183.4);
  assert.equal(shownToKg(90, "metric"), 90);
});

test("switching units and back keeps the number you typed", () => {
  for (const n of [180, 183.4, 205]) {
    assert.equal(Math.round(convertWeight(convertWeight(n, "us", "metric"), "metric", "us") * 10) / 10, n);
    assert.equal(Math.round(convertWeight(convertWeight(n / 2, "metric", "us"), "us", "metric") * 10) / 10, n / 2);
  }
});
