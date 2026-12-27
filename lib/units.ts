// Turning "6 oz" or "2 tbsp" into servings of a food.

const WEIGHT = { g: 1, oz: 28.3495, lb: 453.592, kg: 1000 } as const; // in grams
const VOLUME = { ml: 1, "fl oz": 29.5735, cup: 236.588, tbsp: 14.7868, tsp: 4.92892 } as const; // in ml

export type WeightUnit = keyof typeof WEIGHT;
export type VolumeUnit = keyof typeof VOLUME;
export type Unit = "serving" | WeightUnit | VolumeUnit;
export const WEIGHT_UNITS = Object.keys(WEIGHT) as WeightUnit[];
export const VOLUME_UNITS = Object.keys(VOLUME) as VolumeUnit[];
export const isWeight = (u: Unit): u is WeightUnit => u in WEIGHT;

// What one serving weighs and/or how much space it takes, as far as we know.
export type ServingSizes = { g?: number; ml?: number };

const NUMBER = String.raw`(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+)\s*`;
const find = (desc: string, names: string) => {
  const m = [...desc.matchAll(new RegExp(`${NUMBER}(?:${names})\\b`, "gi"))].pop();
  if (!m) return undefined;
  const n = m[1].split(/\s+/).reduce((sum, part) => { // "1 1/2" → 1.5
    const [a, b] = part.split("/").map(Number);
    return sum + (b ? a / b : a);
  }, 0);
  return n > 0 && Number.isFinite(n) ? n : undefined;
};
const times = (n: number | undefined, by: number) => (n === undefined ? undefined : n * by);

// "2 tbsp (30 g)" → { g: 30, ml: 29.6 }. Metric is preferred because labels round the rest.
export function servingSizes(desc: string): ServingSizes {
  return {
    g: find(desc, "grams?|gm?")
      ?? times(find(desc, "kgs?|kilograms?"), WEIGHT.kg)
      ?? times(find(desc, "oz|ounces?"), WEIGHT.oz) // "12 fl oz" doesn't match: "fl" is in the way
      ?? times(find(desc, "lbs?|pounds?"), WEIGHT.lb),
    ml: find(desc, "ml|milliliters?")
      ?? times(find(desc, "l|liters?"), 1000)
      ?? times(find(desc, "fl\\.?\\s*oz|fluid ounces?"), VOLUME["fl oz"])
      ?? times(find(desc, "cups?"), VOLUME.cup)
      ?? times(find(desc, "tbsps?|tablespoons?"), VOLUME.tbsp)
      ?? times(find(desc, "tsps?|teaspoons?"), VOLUME.tsp),
  };
}

// How many of `unit` make one serving. null = the serving's weight or volume isn't known.
export function perOneServing(unit: Unit, s: ServingSizes): number | null {
  if (unit === "serving") return 1;
  if (isWeight(unit)) return s.g ? s.g / WEIGHT[unit] : null;
  return s.ml ? s.ml / VOLUME[unit] : null;
}

export function toServings(qty: number, unit: Unit, s: ServingSizes): number {
  const each = perOneServing(unit, s);
  return each ? qty / each : 0;
}

// Same portion in another unit, or null if it can't be worked out.
export function convert(qty: number, from: Unit, to: Unit, s: ServingSizes): number | null {
  const a = perOneServing(from, s), b = perOneServing(to, s);
  return a && b ? Number(((qty / a) * b).toPrecision(4)) : null; // 30 g → 0.06614 lb, not 0.07
}

// Grams when we can, otherwise servings
export const defaultUnit = (s: ServingSizes): Unit => (s.g ? "g" : s.ml ? "ml" : "serving");

export const withWeight = (desc: string, grams: number) => (grams > 0 ? `${desc} (${grams} g)` : desc);

export const parseAmount = (text: string) => {
  const n = parseFloat(text.replace(",", "."));
  return n > 0 && Number.isFinite(n) ? n : 0;
};
