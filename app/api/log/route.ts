import * as core from "@/lib/core";
import { route } from "@/lib/http";

// body: { day, meal, servings, food_id | recipe_id | custom }
export const POST = route(async (req) => core.logEntry(await req.json()));
