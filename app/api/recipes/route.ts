import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req) => core.listRecipes(new URL(req.url).searchParams.get("q") ?? ""));
export const POST = route(async (req) => core.saveRecipe(await req.json()));
