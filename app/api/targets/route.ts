import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => core.getTargets());
export const PUT = route(async (req) => core.setTargets(await req.json()));
