import * as core from "@/lib/core";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
// Generic whole foods (per 100 g), e.g. "banana", "chicken breast". Typos are fixed unless exact=1.
// dishes=1 also finds prepared dishes ("pad thai"), each as one regular portion.
export const GET = route(async (req) => {
  const p = new URL(req.url).searchParams;
  if (p.get("dishes") === "1") return core.searchDishes(p.get("q") ?? "");
  return core.searchGeneric(p.get("q") ?? "", p.get("exact") === "1");
});
