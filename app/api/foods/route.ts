import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req) => core.searchFoods(new URL(req.url).searchParams.get("q") ?? "", 100));
export const POST = route(async (req) => core.saveFood(await req.json()));
