// MCP tools = the "buttons" Claude can press in your app.
// Good tool design is most of the work: clear names, clear descriptions, and inputs
// that are hard to get wrong. Claude reads every description below to decide what to call.
import { z } from "zod";
import * as core from "./core";
import { EXTRA_NUTRIENTS, NUTRIENT_DEFS, type NutrientDef } from "./nutrients";

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const fail = (msg: string) => ({ content: [{ type: "text" as const, text: `Error: ${msg}` }], isError: true });
const safe = <A,>(fn: (a: A) => Promise<unknown>) => async (a: A) => {
  try { return ok(await fn(a)); } catch (e: any) { return fail(e?.message ?? String(e)); }
};

const meal = z.enum(["breakfast", "lunch", "dinner", "snack"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD. Omit for today.");
const n = (d: string) => z.number().min(0).describe(d);

const nutrientsInput = (defs: readonly NutrientDef[], d: string) =>
  z.object(Object.fromEntries(defs.map((x) => [x.key, n(`${x.label}, ${x.unit}`).optional()]))).optional().describe(d);

export const INSTRUCTIONS = `Hungry Kalorie is the user's personal calorie and macro tracker.
- Nutrition values in this app are always PER SERVING, exactly as a Nutrition Facts label shows.
- carbs_g is always TOTAL carbs when saving or logging. The daily carb goal is net carbs (total minus fiber), which the app works out itself.
- When the user sends a photo of a Nutrition Facts label: read it carefully, call get_pending_barcodes to see which barcode they just scanned (usually the most recent), then call save_food with that barcode. Read the barcode digits from the photo if they're visible. Report back what you saved so the user can double-check.
- Labels also list saturated fat, cholesterol, potassium, vitamins etc.: put those in the nutrients field, in the units given (convert % Daily Value if that is all that is printed). Leave out anything not shown; missing means unknown, not zero.
- Never guess label values you can't read; ask instead.
- For recipes: compute per-serving macros from the ingredients (use search_foods for real numbers where possible), then save_recipe with the source link.
- Eating out: when the user describes a meal they couldn't weigh, estimate it by dish or by its main parts, log it with estimated: true, and say what you assumed. Restaurant portions are usually larger than home portions.
- If they couldn't track a day at all, use mark_day with "untracked". Blank and untracked days are not zero-calorie days.
- Before logging, use search_foods or list_recipes to find an existing item instead of creating duplicates.`;

export function registerTools(server: any) {
  server.registerTool(
    "get_today_summary",
    {
      title: "Get daily summary",
      description: "Calories and macros eaten on a day, the user's targets, what's remaining, totals for all other nutrients, every log entry (with ids), and whether the day counts (`status`: counted, untracked, blank, or ask = looks incomplete). The carb target is NET carbs (total carbs minus fiber), so compare it with net_carbs_g; `fiber_unknown` entries had no fiber value and count their total carbs. In `nutrients`, `items` is how many entries reported that nutrient; if it is lower than the number of entries, the total is a minimum.",
      inputSchema: z.object({ date: date.optional() }),
      annotations: { readOnlyHint: true },
    },
    safe(async ({ date }: { date?: string }) => core.getDay(date || core.today())),
  );

  server.registerTool(
    "search_foods",
    {
      title: "Search foods",
      description:
        "Search the user's saved food library by name, brand, or barcode. Set include_usda_generic to also search USDA whole foods (values per 100 g; typos are corrected) — useful for estimating recipe macros.",
      inputSchema: z.object({
        query: z.string().describe("Name, brand, or barcode digits"),
        include_usda_generic: z.boolean().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    safe(async ({ query, include_usda_generic }: { query: string; include_usda_generic?: boolean }) => ({
      my_foods: await core.searchFoods(query, 15),
      usda_generic_per_100g: include_usda_generic
        ? await core.searchGeneric(query).catch(() => ({ foods: [], corrected: null }))
        : undefined,
    })),
  );

  server.registerTool(
    "get_pending_barcodes",
    {
      title: "Barcodes waiting for a label",
      description: "Barcodes the user scanned that weren't found anywhere. Newest first. Use the newest when the user sends a label photo.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    safe(async () => core.listPending()),
  );

  server.registerTool(
    "save_food",
    {
      title: "Save a food",
      description:
        "Save a food to the user's library (e.g. read from a Nutrition Facts label photo). Values are PER ONE SERVING as printed. If a barcode is given and already exists, that entry is replaced — there's only ever one entry per barcode.",
      inputSchema: z.object({
        name: z.string(),
        brand: z.string().optional(),
        barcode: z.string().optional().describe("UPC/EAN digits, if known"),
        serving_desc: z.string().describe('Serving size as printed, e.g. "2/3 cup (55 g)"'),
        calories: n("kcal per serving"),
        protein_g: n("grams per serving"),
        carbs_g: n("total carbohydrate, grams per serving"),
        fat_g: n("total fat, grams per serving"),
        fiber_g: n("grams per serving").optional(),
        sugar_g: n("total sugars, grams per serving").optional(),
        sodium_mg: n("mg per serving").optional(),
        nutrients: nutrientsInput(EXTRA_NUTRIENTS, "Other nutrients per serving, if known"),
        source: z.enum(["label", "manual"]).optional().describe("label = read from a package photo"),
      }),
    },
    safe(async (a: any) => core.saveFood({ source: "label", ...a })),
  );

  server.registerTool(
    "save_recipe",
    {
      title: "Save a recipe",
      description: "Save a recipe with PER-SERVING macros. Include the source URL when it came from the web or social media.",
      inputSchema: z.object({
        name: z.string(),
        servings: z.number().positive(),
        ingredients: z.array(z.object({ item: z.string(), amount: z.string().optional() })),
        instructions: z.string().optional().describe("Short numbered steps, in your own words"),
        source_url: z.string().optional(),
        notes: z.string().optional().describe("e.g. how macros were estimated, swaps to make it leaner"),
        calories: n("kcal per serving"),
        protein_g: n("per serving"),
        carbs_g: n("per serving"),
        fat_g: n("per serving"),
        fiber_g: n("per serving").optional(),
        nutrients: nutrientsInput(NUTRIENT_DEFS.filter((x) => x.key !== "fiber_g"), "Other nutrients per serving, if known"),
        cooked_weight_g: z.number().positive().optional().describe("Weight of the whole finished dish in grams, if known. Lets the user log by weight. Recipes built in the app fall back to the uncooked ingredient weight."),
      }),
    },
    safe(async (a: any) => core.saveRecipe(a)),
  );

  server.registerTool(
    "list_recipes",
    {
      title: "List saved recipes",
      description: "List the user's saved recipes, optionally filtered by name.",
      inputSchema: z.object({ query: z.string().optional() }),
      annotations: { readOnlyHint: true },
    },
    safe(async ({ query }: { query?: string }) => core.listRecipes(query ?? "")),
  );

  server.registerTool(
    "log_meal",
    {
      title: "Log food eaten",
      description:
        "Add an entry to the food log. Give exactly one of food_id, recipe_id, or custom (a one-off item with its total macros for ONE serving). Servings multiplies the values.",
      inputSchema: z.object({
        meal,
        servings: z.number().positive().optional().describe("Default 1"),
        date: date.optional(),
        food_id: z.number().int().optional(),
        recipe_id: z.number().int().optional(),
        estimated: z.boolean().optional().describe("true when the amount or nutrition is a rough guess, e.g. a restaurant meal. The app labels it as an estimate."),
        custom: z
          .object({ name: z.string(), calories: z.number().min(0), protein_g: z.number().min(0), carbs_g: z.number().min(0), fat_g: z.number().min(0) })
          .optional(),
      }),
    },
    safe(async (a: any) => core.logEntry({ ...a, day: a.date })),
  );

  server.registerTool(
    "mark_day",
    {
      title: "Mark a day",
      description:
        'Mark a day "untracked" (the user couldn\'t log it properly, so averages and the calorie plan skip it) or "complete" (everything was logged, even if the total is low). "clear" removes the mark.',
      inputSchema: z.object({ date: date.optional(), mark: z.enum(["untracked", "complete", "clear"]) }),
    },
    safe(async ({ date, mark }: { date?: string; mark: "untracked" | "complete" | "clear" }) =>
      core.setDayMark(date || core.today(), mark === "clear" ? null : mark)),
  );

  server.registerTool(
    "remove_log_entry",
    {
      title: "Remove a log entry",
      description: "Delete one log entry by id (get ids from get_today_summary). Use when the user says they logged something by mistake.",
      inputSchema: z.object({ entry_id: z.number().int() }),
      annotations: { destructiveHint: true },
    },
    safe(async ({ entry_id }: { entry_id: number }) => {
      await core.deleteEntry(entry_id);
      return { deleted: entry_id };
    }),
  );
}
