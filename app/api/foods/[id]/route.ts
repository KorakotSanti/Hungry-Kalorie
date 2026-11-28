import * as core from "@/lib/core";
import { idOf, route, type IdCtx } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route<IdCtx>(async (_req, ctx) => core.getFood(await idOf(ctx)));
export const PUT = route<IdCtx>(async (req, ctx) => core.updateFood(await idOf(ctx), await req.json()));
export const DELETE = route<IdCtx>(async (_req, ctx) => core.deleteFood(await idOf(ctx)));
