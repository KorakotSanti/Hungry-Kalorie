import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req) => {
  const date = new URL(req.url).searchParams.get("date") || core.today();
  return core.getDay(date);
});

// body: { day, mark: "untracked" | "complete" | null }
export const PUT = route(async (req) => {
  const { day, mark } = await req.json();
  return core.setDayMark(day, mark);
});
