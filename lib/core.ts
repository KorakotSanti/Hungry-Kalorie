// The app's "brain": every action lives here once.
// The phone UI calls these through /api/* routes; Claude calls them through MCP tools.
import { ready } from "./db";
import { usdaByBarcode, usdaGenericSearch } from "./usda";
import {
  DEFAULT_TARGETS, MEALS, normalizeBarcode, round, todayIn,
  type Food, type FoodInput, type LogEntry, type Macros, type Meal, type Recipe, type RecipeInput, type Targets,
} from "./types";

export const TZ = () => process.env.APP_TIMEZONE || "America/Los_Angeles";
export const today = () => todayIn(TZ());

const num = (v: unknown, d = 0) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? d : Number(v));
const optNum = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));

function cleanFood(f: Partial<FoodInput>): FoodInput {
  if (!f.name || !String(f.name).trim()) throw new Error("Food needs a name");
  return {
    name: String(f.name).trim(),
    brand: f.brand ? String(f.brand).trim() : null,
    barcode: f.barcode ? normalizeBarcode(f.barcode) || null : null,
    serving_desc: f.serving_desc ? String(f.serving_desc).trim() : "1 serving",
    calories: round(num(f.calories)),
    protein_g: round(num(f.protein_g)),
    carbs_g: round(num(f.carbs_g)),
    fat_g: round(num(f.fat_g)),
    fiber_g: optNum(f.fiber_g),
    sugar_g: optNum(f.sugar_g),
    sodium_mg: optNum(f.sodium_mg),
    source: (["usda", "label", "manual"].includes(f.source as string) ? f.source : "manual") as FoodInput["source"],
    source_ref: f.source_ref ?? null,
  };
}

// ---------- Foods ----------

export async function searchFoods(q: string, limit = 25): Promise<Food[]> {
  const sql = await ready();
  const term = q.trim();
  if (!term) return sql<Food[]>`SELECT * FROM foods ORDER BY updated_at DESC LIMIT ${limit}`;
  const like = `%${term}%`;
  return sql<Food[]>`
    SELECT * FROM foods
    WHERE name ILIKE ${like} OR brand ILIKE ${like} OR barcode = ${normalizeBarcode(term) || "-"}
    ORDER BY updated_at DESC LIMIT ${limit}`;
}

export async function getFood(id: number): Promise<Food | null> {
  const sql = await ready();
  const [f] = await sql<Food[]>`SELECT * FROM foods WHERE id = ${id}`;
  return f ?? null;
}

export async function getFoodByBarcode(code: string): Promise<Food | null> {
  const sql = await ready();
  const bc = normalizeBarcode(code);
  if (!bc) return null;
  const [f] = await sql<Food[]>`SELECT * FROM foods WHERE barcode = ${bc}`;
  return f ?? null;
}

// Saves a food. If the barcode already exists, that entry is replaced, so there is
// always exactly ONE entry per barcode. Also clears it from the "Needs label" list.
export async function saveFood(input: Partial<FoodInput>): Promise<Food> {
  const sql = await ready();
  const f = cleanFood(input);
  const [row] = f.barcode
    ? await sql<Food[]>`
        INSERT INTO foods ${sql(f)}
        ON CONFLICT (barcode) DO UPDATE SET
          name = EXCLUDED.name, brand = EXCLUDED.brand, serving_desc = EXCLUDED.serving_desc,
          calories = EXCLUDED.calories, protein_g = EXCLUDED.protein_g, carbs_g = EXCLUDED.carbs_g,
          fat_g = EXCLUDED.fat_g, fiber_g = EXCLUDED.fiber_g, sugar_g = EXCLUDED.sugar_g,
          sodium_mg = EXCLUDED.sodium_mg, source = EXCLUDED.source, source_ref = EXCLUDED.source_ref,
          updated_at = now()
        RETURNING *`
    : await sql<Food[]>`INSERT INTO foods ${sql(f)} RETURNING *`;
  if (f.barcode) await sql`DELETE FROM pending_barcodes WHERE barcode = ${f.barcode}`;
  return row;
}

export async function updateFood(id: number, input: Partial<FoodInput>): Promise<Food> {
  const sql = await ready();
  const existing = await getFood(id);
  if (!existing) throw new Error("Food not found");
  const f = cleanFood({ ...existing, ...input });
  const [row] = await sql<Food[]>`
    UPDATE foods SET ${sql(f)}, updated_at = now() WHERE id = ${id} RETURNING *`;
  if (f.barcode) await sql`DELETE FROM pending_barcodes WHERE barcode = ${f.barcode}`;
  return row;
}

export async function deleteFood(id: number) {
  const sql = await ready();
  await sql`DELETE FROM foods WHERE id = ${id}`;
}

// ---------- Barcode flow: your library → USDA → "Needs label" ----------

export type BarcodeResult =
  | { status: "library"; food: Food }
  | { status: "usda"; food: FoodInput }
  | { status: "missing"; barcode: string; error?: string };

export async function lookupBarcode(code: string): Promise<BarcodeResult> {
  const bc = normalizeBarcode(code);
  if (!bc) throw new Error("Not a valid barcode");
  const mine = await getFoodByBarcode(bc);
  if (mine) return { status: "library", food: mine };
  try {
    const usda = await usdaByBarcode(bc);
    if (usda) return { status: "usda", food: { ...usda, barcode: bc } };
  } catch (e: any) {
    await addPending(bc);
    return { status: "missing", barcode: bc, error: `USDA lookup failed (${e.message})` };
  }
  await addPending(bc);
  return { status: "missing", barcode: bc };
}

export async function addPending(code: string) {
  const sql = await ready();
  const bc = normalizeBarcode(code);
  if (bc) await sql`INSERT INTO pending_barcodes (barcode) VALUES (${bc}) ON CONFLICT DO NOTHING`;
}

export async function listPending(): Promise<{ barcode: string; created_at: string }[]> {
  const sql = await ready();
  return sql`SELECT barcode, created_at FROM pending_barcodes ORDER BY created_at DESC`;
}

export async function removePending(code: string) {
  const sql = await ready();
  await sql`DELETE FROM pending_barcodes WHERE barcode = ${normalizeBarcode(code)}`;
}

export async function searchGeneric(q: string): Promise<FoodInput[]> {
  if (!q.trim()) return [];
  return usdaGenericSearch(q.trim());
}

// ---------- Recipes ----------

export async function saveRecipe(input: Partial<RecipeInput>): Promise<Recipe> {
  const sql = await ready();
  if (!input.name) throw new Error("Recipe needs a name");
  const r = {
    name: String(input.name).trim(),
    servings: Math.max(num(input.servings, 1), 0.1),
    ingredients: sql.json((input.ingredients ?? []) as any),
    instructions: input.instructions ?? null,
    source_url: input.source_url ?? null,
    notes: input.notes ?? null,
    calories: round(num(input.calories)),
    protein_g: round(num(input.protein_g)),
    carbs_g: round(num(input.carbs_g)),
    fat_g: round(num(input.fat_g)),
    fiber_g: optNum(input.fiber_g),
  };
  const [row] = await sql<Recipe[]>`INSERT INTO recipes ${sql(r)} RETURNING *`;
  return row;
}

export async function listRecipes(q = ""): Promise<Recipe[]> {
  const sql = await ready();
  const like = `%${q.trim()}%`;
  return sql<Recipe[]>`SELECT * FROM recipes WHERE name ILIKE ${like} ORDER BY created_at DESC LIMIT 100`;
}

export async function getRecipe(id: number): Promise<Recipe | null> {
  const sql = await ready();
  const [r] = await sql<Recipe[]>`SELECT * FROM recipes WHERE id = ${id}`;
  return r ?? null;
}

export async function deleteRecipe(id: number) {
  const sql = await ready();
  await sql`DELETE FROM recipes WHERE id = ${id}`;
}

// ---------- Log ----------

export type LogInput = {
  day?: string;
  meal?: Meal;
  servings?: number;
  food_id?: number;
  recipe_id?: number;
  // or log something one-off without saving it as a food:
  custom?: Partial<Macros> & { name: string };
};

export async function logEntry(input: LogInput): Promise<LogEntry> {
  const sql = await ready();
  const servings = Math.max(num(input.servings, 1), 0);
  const meal: Meal = MEALS.includes(input.meal as Meal) ? (input.meal as Meal) : "snack";
  const day = input.day && /^\d{4}-\d{2}-\d{2}$/.test(input.day) ? input.day : today();

  let name: string, base: Macros, food_id: number | null = null, recipe_id: number | null = null;
  if (input.food_id) {
    const f = await getFood(Number(input.food_id));
    if (!f) throw new Error(`No food with id ${input.food_id}`);
    name = f.brand ? `${f.name} (${f.brand})` : f.name;
    base = f; food_id = f.id;
  } else if (input.recipe_id) {
    const r = await getRecipe(Number(input.recipe_id));
    if (!r) throw new Error(`No recipe with id ${input.recipe_id}`);
    name = r.name; base = r; recipe_id = r.id;
  } else if (input.custom?.name) {
    name = input.custom.name;
    base = { calories: num(input.custom.calories), protein_g: num(input.custom.protein_g), carbs_g: num(input.custom.carbs_g), fat_g: num(input.custom.fat_g) };
  } else {
    throw new Error("Provide food_id, recipe_id, or custom");
  }

  const row = {
    day, meal, food_id, recipe_id, name, servings,
    calories: round(base.calories * servings),
    protein_g: round(base.protein_g * servings),
    carbs_g: round(base.carbs_g * servings),
    fat_g: round(base.fat_g * servings),
  };
  const [entry] = await sql<LogEntry[]>`INSERT INTO log_entries ${sql(row)} RETURNING *`;
  return entry;
}

export async function deleteEntry(id: number) {
  const sql = await ready();
  await sql`DELETE FROM log_entries WHERE id = ${id}`;
}

export async function getDay(day = today()) {
  const sql = await ready();
  const entries = await sql<LogEntry[]>`
    SELECT * FROM log_entries WHERE day = ${day} ORDER BY created_at`;
  const totals = entries.reduce(
    (t, e) => ({
      calories: t.calories + e.calories, protein_g: t.protein_g + e.protein_g,
      carbs_g: t.carbs_g + e.carbs_g, fat_g: t.fat_g + e.fat_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
  const targets = await getTargets();
  const r = (m: Macros): Macros => ({ calories: round(m.calories, 0), protein_g: round(m.protein_g), carbs_g: round(m.carbs_g), fat_g: round(m.fat_g) });
  return {
    day,
    entries,
    totals: r(totals),
    targets,
    remaining: r({
      calories: targets.calories - totals.calories, protein_g: targets.protein_g - totals.protein_g,
      carbs_g: targets.carbs_g - totals.carbs_g, fat_g: targets.fat_g - totals.fat_g,
    }),
  };
}

// ---------- Targets ----------

export async function getTargets(): Promise<Targets> {
  const sql = await ready();
  const [row] = await sql<{ value: Targets }[]>`SELECT value FROM settings WHERE key = 'targets'`;
  return { ...DEFAULT_TARGETS, ...(row?.value ?? {}) };
}

export async function setTargets(t: Partial<Targets>): Promise<Targets> {
  const sql = await ready();
  const merged = { ...(await getTargets()) };
  for (const k of ["calories", "protein_g", "carbs_g", "fat_g"] as const) {
    if (t[k] !== undefined && !isNaN(Number(t[k]))) merged[k] = Number(t[k]);
  }
  await sql`
    INSERT INTO settings (key, value) VALUES ('targets', ${sql.json(merged)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return merged;
}
