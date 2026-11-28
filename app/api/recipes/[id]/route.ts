import * as core from "@/lib/core";
import { idOf, route, type IdCtx } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route<IdCtx>(async (_req, ctx) => core.getRecipe(await idOf(ctx)));
export const DELETE = route<IdCtx>(async (_req, ctx) => core.deleteRecipe(await idOf(ctx)));
