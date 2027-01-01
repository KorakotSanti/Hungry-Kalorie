import * as core from "@/lib/core";
import { route } from "@/lib/http";

// body: { day, meal, items: [{ food_id | recipe_id | food | custom, servings, amount }] }. All saved as estimates.
export const POST = route(async (req) => core.logMeal(await req.json()));
