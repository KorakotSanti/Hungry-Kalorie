import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => core.listPending());
export const POST = route(async (req) => core.addPending((await req.json()).barcode));
export const DELETE = route(async (req) => core.removePending(new URL(req.url).searchParams.get("barcode") ?? ""));
