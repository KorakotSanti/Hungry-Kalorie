import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
// Your library → USDA → added to "Needs label"
export const GET = route<{ params: Promise<{ code: string }> }>(async (_req, ctx) =>
  core.lookupBarcode((await ctx.params).code),
);
