import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const DELETE = route<{ params: Promise<{ day: string }> }>(async (_req, ctx) => core.deleteWeighIn((await ctx.params).day));
