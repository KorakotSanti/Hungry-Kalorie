// USDA FoodData Central lookups.
// Branded foods come from manufacturers (one record per barcode), which is why
// we don't get the "15 versions of the same yogurt" problem.
// Free key: https://fdc.nal.usda.gov/api-key-signup  (DEMO_KEY works for testing)
import { normalizeBarcode, round, type FoodInput } from "./types";

const BASE = "https://api.nal.usda.gov/fdc/v1";
const key = () => process.env.USDA_API_KEY || "DEMO_KEY";

// USDA nutrient numbers
const N = { kcal: "208", protein: "203", fat: "204", carbs: "205", fiber: "291", sugar: "269", sodium: "307" };

async function get(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams({ ...params, api_key: key() });
  const res = await fetch(`${BASE}${path}?${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`USDA ${res.status}`);
  return res.json();
}

// Reads a nutrient from either the search format or the detail format.
function nutrient(food: any, num: string): number | undefined {
  for (const n of food.foodNutrients ?? []) {
    const number = n.nutrientNumber ?? n.nutrient?.number;
    if (String(number) === num) {
      const v = n.value ?? n.amount;
      if (typeof v === "number") return v;
    }
  }
  return undefined;
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

// Turn a USDA branded record into "per serving" values like the label shows.
export function brandedToFood(food: any): FoodInput {
  const label = food.labelNutrients ?? {};
  const lv = (k: string) => (typeof label[k]?.value === "number" ? label[k].value : undefined);

  const size = Number(food.servingSize);
  const unit = String(food.servingSizeUnit ?? "").toLowerCase();
  const per100 = size > 0 && ["g", "grm", "ml", "mlt"].includes(unit) ? size / 100 : undefined;
  // Branded foodNutrients are per 100 g/ml; scale to one serving when the label block is missing.
  const scaled = (num: string) => {
    const v = nutrient(food, num);
    return v === undefined || per100 === undefined ? undefined : v * per100;
  };
  const pick = (labelKey: string, num: string) => lv(labelKey) ?? scaled(num);

  const unitText = unit.startsWith("g") ? "g" : unit.startsWith("m") ? "ml" : unit;
  const household = (food.householdServingFullText ?? "").trim();
  const metric = size > 0 ? `${round(size)} ${unitText}` : "";
  const serving_desc = household && metric ? `${household} (${metric})` : household || metric || "1 serving";

  return {
    name: titleCase(food.description ?? "Unknown food"),
    brand: food.brandName || food.brandOwner ? titleCase(food.brandName || food.brandOwner) : null,
    barcode: food.gtinUpc ? normalizeBarcode(food.gtinUpc) : null,
    serving_desc,
    calories: round(pick("calories", N.kcal) ?? 0),
    protein_g: round(pick("protein", N.protein) ?? 0),
    carbs_g: round(pick("carbohydrates", N.carbs) ?? 0),
    fat_g: round(pick("fat", N.fat) ?? 0),
    fiber_g: optRound(pick("fiber", N.fiber)),
    sugar_g: optRound(pick("sugars", N.sugar)),
    sodium_mg: optRound(pick("sodium", N.sodium)),
    source: "usda",
    source_ref: food.fdcId ? `fdc:${food.fdcId}` : null,
  };
}

const optRound = (v: number | undefined) => (v === undefined ? null : round(v));

// Barcode → one food (or null). Picks the most recently published record for that exact barcode.
export async function usdaByBarcode(code: string): Promise<FoodInput | null> {
  const want = normalizeBarcode(code);
  const data = await get("/foods/search", { query: want, dataType: "Branded", pageSize: "25" });
  const matches = (data.foods ?? [])
    .filter((f: any) => f.gtinUpc && normalizeBarcode(f.gtinUpc) === want)
    .sort((a: any, b: any) => String(b.publishedDate ?? "").localeCompare(String(a.publishedDate ?? "")));
  if (!matches.length) return null;
  // The detail endpoint has `labelNutrients` = exactly what's printed on the package.
  try {
    const detail = await get(`/food/${matches[0].fdcId}`, {});
    return brandedToFood(detail);
  } catch {
    return brandedToFood(matches[0]);
  }
}

// Generic whole foods ("banana", "chicken breast raw"), always per 100 g.
export async function usdaGenericSearch(query: string): Promise<FoodInput[]> {
  const data = await get("/foods/search", {
    query,
    dataType: "Foundation,SR Legacy",
    pageSize: "8",
  });
  return (data.foods ?? []).map((f: any) => ({
    name: titleCase(f.description),
    brand: null,
    barcode: null,
    serving_desc: "100 g",
    calories: round(nutrient(f, N.kcal) ?? kcalFromEnergyKj(f) ?? 0),
    protein_g: round(nutrient(f, N.protein) ?? 0),
    carbs_g: round(nutrient(f, N.carbs) ?? 0),
    fat_g: round(nutrient(f, N.fat) ?? 0),
    fiber_g: optRound(nutrient(f, N.fiber)),
    sugar_g: optRound(nutrient(f, N.sugar)),
    sodium_mg: optRound(nutrient(f, N.sodium)),
    source: "usda" as const,
    source_ref: `fdc:${f.fdcId}`,
  }));
}

// Some Foundation foods report energy only as Atwater kcal (957/958) or kJ (268).
function kcalFromEnergyKj(f: any): number | undefined {
  return nutrient(f, "958") ?? nutrient(f, "957") ?? ((v) => (v ? v / 4.184 : undefined))(nutrient(f, "268"));
}
