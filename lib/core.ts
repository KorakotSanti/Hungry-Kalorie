// The app's "brain": every action lives here once.
// The phone UI calls these through /api/* routes; Claude calls them through MCP tools.
import { ready } from "./db";
import { dayStatus, type DayMark } from "./days";
import { dayTotals, readTargets } from "./macros";
import { allNutrients, cleanNutrients, EXTRA_NUTRIENTS, scaleNutrients, sumNutrients, type Nutrients } from "./nutrients";
import { amountText, dishWeight, isBuilt, perServing, recipeTotals, servingsOf, uncookedWeight } from "./recipe";
import { ACTIVITY, learnedMaintenance, type SavedPlan } from "./plan";
import { correctQuery } from "./spelling";
import { usdaByBarcode, usdaByRef, usdaDishSearch, usdaGenericSearch } from "./usda";
import {
  MEALS, normalizeBarcode, round, todayIn,
  type Day, type Food, type FoodInput, type Ingredient, type LogEntry, type Macros, type Meal, type Recipe, type RecipeInput, type Targets,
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
    nutrients: f.nutrients === null ? null : cleanNutrients(f.nutrients, EXTRA_NUTRIENTS),
    source: (["usda", "label", "manual"].includes(f.source as string) ? f.source : "manual") as FoodInput["source"],
    source_ref: f.source_ref ?? null,
  };
}

const jsonOrNull = (sql: Awaited<ReturnType<typeof ready>>, v: unknown) => (v == null ? null : sql.json(v as any));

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
  const cols = { ...f, nutrients: jsonOrNull(sql, f.nutrients) };
  const [row] = f.barcode
    ? await sql<Food[]>`
        INSERT INTO foods ${sql(cols)}
        ON CONFLICT (barcode) DO UPDATE SET
          name = EXCLUDED.name, brand = EXCLUDED.brand, serving_desc = EXCLUDED.serving_desc,
          calories = EXCLUDED.calories, protein_g = EXCLUDED.protein_g, carbs_g = EXCLUDED.carbs_g,
          fat_g = EXCLUDED.fat_g, fiber_g = EXCLUDED.fiber_g, sugar_g = EXCLUDED.sugar_g,
          sodium_mg = EXCLUDED.sodium_mg, nutrients = EXCLUDED.nutrients, source = EXCLUDED.source, source_ref = EXCLUDED.source_ref,
          updated_at = now()
        RETURNING *`
    : await sql<Food[]>`INSERT INTO foods ${sql(cols)} RETURNING *`;
  if (f.barcode) await sql`DELETE FROM pending_barcodes WHERE barcode = ${f.barcode}`;
  return row;
}

export async function updateFood(id: number, input: Partial<FoodInput>): Promise<Food> {
  const sql = await ready();
  const existing = await getFood(id);
  if (!existing) throw new Error("Food not found");
  const f = cleanFood({ ...existing, ...input });
  const [row] = await sql<Food[]>`
    UPDATE foods SET ${sql({ ...f, nutrients: jsonOrNull(sql, f.nutrients) })}, updated_at = now() WHERE id = ${id} RETURNING *`;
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

export type GenericSearch = { foods: FoodInput[]; corrected: string | null };

// Fixes typos first ("brocolli" → "broccoli"); `corrected` says what was searched instead.
// exact = search precisely what was typed.
export async function searchGeneric(q: string, exact = false): Promise<GenericSearch> {
  const typed = q.trim();
  if (!typed) return { foods: [], corrected: null };
  const fixed = exact ? typed : correctQuery(typed);
  return { foods: await usdaGenericSearch(fixed), corrected: fixed === typed.toLowerCase() || exact ? null : fixed };
}

// For eating out: dishes and basic foods. Searches what you typed, and fixes typos only if that finds nothing.
export async function searchDishes(q: string): Promise<GenericSearch> {
  const typed = q.trim();
  if (!typed) return { foods: [], corrected: null };
  const foods = await usdaDishSearch(typed);
  const fixed = correctQuery(typed);
  if (foods.length || fixed === typed.toLowerCase()) return { foods, corrected: null };
  const better = await usdaDishSearch(fixed);
  return { foods: better, corrected: better.length ? fixed : null };
}

// USDA foods saved before vitamins and minerals were tracked get them on their next use.
// Never blocks logging: if USDA is down we just try again next time.
async function fillNutrients(f: Food): Promise<Food> {
  if (f.nutrients || f.source !== "usda" || !f.source_ref?.startsWith("fdc:")) return f;
  try {
    const fresh = await usdaByRef(f.source_ref);
    if (fresh.serving_desc !== f.serving_desc) return f; // you changed the serving size, so amounts wouldn't match
    return await updateFood(f.id, { nutrients: fresh.nutrients });
  } catch {
    return f;
  }
}

// ---------- Recipes ----------

const posOrNull = (v: unknown) => { const n = optNum(v); return n && n > 0 ? n : null; };

function cleanIngredient(i: Ingredient): Ingredient {
  const item = String(i.item ?? "").trim();
  if (!i.per) return i.amount ? { item, amount: String(i.amount) } : { item };
  const ing: Ingredient = {
    item,
    quantity: Math.max(num(i.quantity), 0),
    unit: i.unit ?? "serving",
    serving_desc: i.serving_desc || "1 serving",
    per: {
      calories: num(i.per.calories), protein_g: num(i.per.protein_g), carbs_g: num(i.per.carbs_g), fat_g: num(i.per.fat_g),
      nutrients: cleanNutrients(i.per.nutrients),
    },
  };
  return { ...ing, amount: amountText(ing) };
}

function cleanRecipe(input: Partial<RecipeInput>): RecipeInput {
  if (!input.name || !String(input.name).trim()) throw new Error("Recipe needs a name");
  const ingredients = (input.ingredients ?? []).map(cleanIngredient);
  const cooked_weight_g = posOrNull(input.cooked_weight_g);
  const serving_g = posOrNull(input.serving_g);
  if (serving_g && !dishWeight({ servings: 1, cooked_weight_g, ingredients })) {
    const { missing } = uncookedWeight(ingredients);
    throw new Error(`${missing.length ? `Add a weight for ${missing.join(", ")}, or enter` : "Enter"} the cooked weight, to use a serving size in grams`);
  }
  const servings = servingsOf({ servings: Math.max(num(input.servings, 1), 0.1), cooked_weight_g, serving_g, ingredients });

  // Built in the app: work the numbers out from the ingredients. Otherwise trust what was sent.
  const n = isBuilt(ingredients)
    ? perServing(recipeTotals(ingredients), servings)
    : {
        calories: round(num(input.calories)), protein_g: round(num(input.protein_g)),
        carbs_g: round(num(input.carbs_g)), fat_g: round(num(input.fat_g)),
        nutrients: cleanNutrients(allNutrients(input)),
      };
  return {
    name: String(input.name).trim(),
    servings, ingredients, cooked_weight_g, serving_g,
    instructions: input.instructions || null,
    source_url: input.source_url || null,
    notes: input.notes || null,
    ...n,
    fiber_g: n.nutrients.fiber_g ?? null,
  };
}

export async function saveRecipe(input: Partial<RecipeInput>): Promise<Recipe> {
  const sql = await ready();
  const r = cleanRecipe(input);
  const cols = { ...r, ingredients: sql.json(r.ingredients as any), nutrients: jsonOrNull(sql, r.nutrients) };
  const [row] = await sql<Recipe[]>`INSERT INTO recipes ${sql(cols)} RETURNING *`;
  return row;
}

export async function updateRecipe(id: number, input: Partial<RecipeInput>): Promise<Recipe> {
  const sql = await ready();
  const existing = await getRecipe(id);
  if (!existing) throw new Error("Recipe not found");
  const r = cleanRecipe({ ...existing, ...input });
  const cols = { ...r, ingredients: sql.json(r.ingredients as any), nutrients: jsonOrNull(sql, r.nutrients) };
  const [row] = await sql<Recipe[]>`UPDATE recipes SET ${sql(cols)} WHERE id = ${id} RETURNING *`;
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
  amount?: string; // how the portion was entered, for display ("6 oz")
  food_id?: number;
  recipe_id?: number;
  // or log something one-off without saving it as a food:
  custom?: Partial<Macros> & { name: string; nutrients?: Nutrients };
  estimated?: boolean;
};

const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

async function entryRow(input: LogInput) {
  const sql = await ready();
  const servings = Math.max(num(input.servings, 1), 0);
  const meal: Meal = MEALS.includes(input.meal as Meal) ? (input.meal as Meal) : "snack";
  const day = isDay(input.day) ? input.day : today();

  let name: string, base: Macros, food_id: number | null = null, recipe_id: number | null = null;
  let nutrients: Nutrients;
  if (input.food_id) {
    const found = await getFood(Number(input.food_id));
    if (!found) throw new Error(`No food with id ${input.food_id}`);
    const f = await fillNutrients(found);
    name = f.brand ? `${f.name} (${f.brand})` : f.name;
    base = f; food_id = f.id; nutrients = allNutrients(f);
  } else if (input.recipe_id) {
    const r = await getRecipe(Number(input.recipe_id));
    if (!r) throw new Error(`No recipe with id ${input.recipe_id}`);
    name = r.name; base = r; recipe_id = r.id; nutrients = allNutrients(r);
  } else if (input.custom?.name) {
    name = input.custom.name;
    base = { calories: num(input.custom.calories), protein_g: num(input.custom.protein_g), carbs_g: num(input.custom.carbs_g), fat_g: num(input.custom.fat_g) };
    nutrients = cleanNutrients(input.custom.nutrients);
  } else {
    throw new Error("Provide food_id, recipe_id, or custom");
  }

  return {
    day, meal, food_id, recipe_id, name, servings,
    calories: round(base.calories * servings),
    protein_g: round(base.protein_g * servings),
    carbs_g: round(base.carbs_g * servings),
    fat_g: round(base.fat_g * servings),
    amount: input.amount ? String(input.amount).slice(0, 40) : null,
    nutrients: sql.json(scaleNutrients(nutrients, servings)),
    estimated: !!input.estimated,
  };
}

export async function logEntry(input: LogInput): Promise<LogEntry> {
  const sql = await ready();
  const row = await entryRow(input);
  const [entry] = await sql<LogEntry[]>`INSERT INTO log_entries ${sql(row)} RETURNING *`;
  return entry;
}

export type MealItem = Pick<LogInput, "food_id" | "recipe_id" | "custom" | "amount"> & { servings: number; food?: FoodInput };

// USDA foods have no barcode, so match on where they came from instead of adding a copy every time.
async function keepFood(f: FoodInput): Promise<number> {
  const sql = await ready();
  const [have] = f.source_ref
    ? await sql<{ id: number }[]>`SELECT id FROM foods WHERE source_ref = ${f.source_ref} AND serving_desc = ${f.serving_desc} ORDER BY id LIMIT 1`
    : [];
  return have?.id ?? (await saveFood(f)).id;
}

// Eating out: several rough items at once. Every item is checked before anything is logged,
// and they're saved in one statement, so a failed save never leaves half a meal behind.
export async function logMeal({ day, meal, items }: { day?: string; meal: Meal; items: MealItem[] }): Promise<LogEntry[]> {
  const sql = await ready();
  if (!items?.length) throw new Error("Add something to the meal first");
  const rows = [];
  for (const { food, ...item } of items) {
    if (!(Number(item.servings) > 0)) throw new Error("Every item needs an amount");
    rows.push(await entryRow({ ...item, ...(food ? { food_id: await keepFood(food) } : {}), day, meal, estimated: true }));
  }
  return sql<LogEntry[]>`INSERT INTO log_entries ${sql(rows)} RETURNING *`;
}

// Mark a day as not tracked (skipped by averages and the plan) or complete (counted even if low).
export async function setDayMark(day: string, mark: DayMark) {
  const sql = await ready();
  if (!isDay(day)) throw new Error("Not a valid date");
  if (mark === null) await sql`DELETE FROM day_marks WHERE day = ${day}`;
  else if (mark === "untracked" || mark === "complete") {
    await sql`INSERT INTO day_marks (day, mark) VALUES (${day}, ${mark}) ON CONFLICT (day) DO UPDATE SET mark = EXCLUDED.mark`;
  } else throw new Error("A day can be untracked, complete, or null to clear it");
  return { day, mark };
}

export async function deleteEntry(id: number) {
  const sql = await ready();
  await sql`DELETE FROM log_entries WHERE id = ${id}`;
}

export async function getDay(day = today()): Promise<Day> {
  const sql = await ready();
  const entries = await sql<LogEntry[]>`
    SELECT * FROM log_entries WHERE day = ${day} ORDER BY created_at, id`;
  const [marked] = await sql<{ mark: DayMark }[]>`SELECT mark FROM day_marks WHERE day = ${day}`;
  const mark = marked?.mark ?? null;
  const { totals, fiber_unknown } = dayTotals(entries);
  const targets = await getTargets();
  return {
    day,
    entries,
    totals,
    fiber_unknown,
    nutrients: sumNutrients(entries.map((e) => e.nutrients)),
    targets,
    remaining: {
      calories: round(targets.calories - totals.calories, 0), protein_g: round(targets.protein_g - totals.protein_g),
      net_carbs_g: round(targets.net_carbs_g - totals.net_carbs_g), fat_g: round(targets.fat_g - totals.fat_g),
    },
    estimated_kcal: round(entries.reduce((sum, e) => sum + (e.estimated ? e.calories : 0), 0), 0),
    mark,
    status: dayStatus({ mark, kcal: totals.calories, entries: entries.length, target: targets.calories }),
  };
}

// ---------- Targets ----------

export async function getTargets(): Promise<Targets> {
  const sql = await ready();
  const [row] = await sql<{ value: Targets }[]>`SELECT value FROM settings WHERE key = 'targets'`;
  return readTargets(row?.value);
}

export async function setTargets(t: Partial<Targets>): Promise<Targets> {
  const sql = await ready();
  const merged = { ...(await getTargets()) };
  for (const k of ["calories", "protein_g", "net_carbs_g", "fat_g"] as const) {
    if (t[k] !== undefined && !isNaN(Number(t[k]))) merged[k] = Number(t[k]);
  }
  await sql`
    INSERT INTO settings (key, value) VALUES ('targets', ${sql.json(merged)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return merged;
}

// ---------- Calorie plan ----------

export type WeighIn = { day: string; kg: number };

export async function listWeighIns(): Promise<WeighIn[]> {
  const sql = await ready();
  return [...await sql<WeighIn[]>`SELECT day, kg FROM weigh_ins ORDER BY day`].map(({ day, kg }) => ({ day, kg }));
}

export async function saveWeighIn(day: string, weight: number): Promise<WeighIn> {
  const sql = await ready();
  const kg = Number(weight);
  if (!isDay(day)) throw new Error("Not a valid date");
  if (!(kg >= 20 && kg <= 500)) throw new Error("That weight doesn't look right");
  await sql`INSERT INTO weigh_ins (day, kg) VALUES (${day}, ${kg}) ON CONFLICT (day) DO UPDATE SET kg = EXCLUDED.kg`;
  return { day, kg };
}

export async function deleteWeighIn(day: string) {
  const sql = await ready();
  if (!isDay(day)) throw new Error("Not a valid date");
  await sql`DELETE FROM weigh_ins WHERE day = ${day}`;
}

const daysAgo = (n: number) => {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Finished days that say something true about how much you eat (see lib/days.ts). Today isn't over, so it's left out.
async function countedDays(back: number): Promise<{ day: string; kcal: number; estimated: number }[]> {
  const sql = await ready();
  const { calories: target } = await getTargets();
  const rows = await sql<{ day: string; kcal: number; estimated: number; entries: number; mark: DayMark }[]>`
    SELECT COALESCE(l.day, m.day) AS day, COALESCE(l.kcal, 0) AS kcal, COALESCE(l.estimated, 0) AS estimated,
      COALESCE(l.entries, 0) AS entries, m.mark
    FROM (
      SELECT day, SUM(calories) AS kcal, SUM(calories) FILTER (WHERE estimated) AS estimated, COUNT(*)::int AS entries
      FROM log_entries GROUP BY day
    ) l FULL JOIN day_marks m ON m.day = l.day
    WHERE COALESCE(l.day, m.day) >= ${daysAgo(back)} AND COALESCE(l.day, m.day) < ${today()}
    ORDER BY 1`;
  return rows.filter((r) => dayStatus({ ...r, target }) === "counted").map(({ day, kcal, estimated }) => ({ day, kcal, estimated }));
}

export async function getPlan() {
  const sql = await ready();
  const [row] = await sql<{ value: SavedPlan }[]>`SELECT value FROM settings WHERE key = 'plan'`;
  const weighIns = await listWeighIns();
  const days = await countedDays(28);
  const week = days.filter((d) => d.day >= daysAgo(7));
  return {
    plan: row?.value ?? null,
    weighIns,
    learned: learnedMaintenance(days, weighIns.filter((w) => w.day >= daysAgo(28))),
    last7: {
      average: week.length ? round(week.reduce((s, d) => s + d.kcal, 0) / week.length, 0) : null,
      counted: week.length,
      estimated_kcal: round(week.reduce((s, d) => s + d.estimated, 0), 0),
    },
    targets: await getTargets(),
  };
}

export async function savePlan(p: SavedPlan): Promise<SavedPlan> {
  const sql = await ready();
  const { sex, activity } = p.profile ?? {};
  const age = num(p.profile?.age), height_cm = num(p.profile?.height_cm), goal_kg = num(p.goal_kg);
  if (!["male", "female"].includes(sex)) throw new Error("Choose male or female, which the formula needs");
  if (!(age >= 18 && age <= 120)) throw new Error("Enter an age of 18 or over. The formula is for adults.");
  if (!(height_cm >= 100 && height_cm <= 250)) throw new Error("That height doesn't look right");
  if (!Object.hasOwn(ACTIVITY, activity)) throw new Error("Choose how active you are");
  if (!(goal_kg >= 20 && goal_kg <= 500)) throw new Error("That goal weight doesn't look right");
  const plan: SavedPlan = {
    profile: { sex, age, height_cm, activity }, goal_kg,
    deficit: Math.max(0, num(p.deficit)), adjust: num(p.adjust), units: p.units === "metric" ? "metric" : "us",
  };
  await sql`
    INSERT INTO settings (key, value) VALUES ('plan', ${sql.json(plan)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return plan;
}
