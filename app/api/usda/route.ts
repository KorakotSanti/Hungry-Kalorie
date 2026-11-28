import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
// Generic whole foods (per 100 g), e.g. "banana", "chicken breast"
export const GET = route(async (req) => core.searchGeneric(new URL(req.url).searchParams.get("q") ?? ""));
