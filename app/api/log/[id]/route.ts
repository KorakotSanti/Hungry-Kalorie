import * as core from "@/lib/core";
import { idOf, route, type IdCtx } from "@/lib/http";

export const DELETE = route<IdCtx>(async (_req, ctx) => core.deleteEntry(await idOf(ctx)));
