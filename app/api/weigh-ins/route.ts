import * as core from "@/lib/core";
import { route } from "@/lib/http";

// body: { day, kg }. One weigh-in per day; a newer one replaces it.
export const POST = route(async (req) => {
  const { day, kg } = await req.json();
  return core.saveWeighIn(day, kg);
});
