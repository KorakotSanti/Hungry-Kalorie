import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => core.getPlan());
// Saving a plan doesn't touch your daily targets; the screen sends those to /api/targets when you choose to use them.
export const PUT = route(async (req) => core.savePlan(await req.json()));
