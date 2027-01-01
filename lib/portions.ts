// How much a "regular" portion is when you can't weigh your food.
export const SIZES = { small: 0.7, regular: 1, large: 1.5 } as const;
export type Size = keyof typeof SIZES;

type Measure = { disseminationText?: string; gramWeight?: number; rank?: number };

// USDA lists these dishes by the cup, which is a home-sized helping. A restaurant plate or bowl
// is closer to two, and counting one would make eating out look far lighter than it is.
const PLATED = /mixed dish|fried rice|stir-fry|macaroni|soup/i;

// The portion to start from, or null if USDA doesn't give one.
export function regularPortion(measures: Measure[] | undefined, category: string | undefined): { label: string; grams: number } | null {
  const usable = (measures ?? [])
    .filter((m) => m.disseminationText && m.gramWeight && !/not specified/i.test(m.disseminationText))
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const pick = usable.find((m) => /\b(medium|regular)\b/i.test(m.disseminationText!)) ?? usable[0];
  if (!pick) return null;
  if (pick.disseminationText === "1 cup" && PLATED.test(category ?? "")) return { label: "2 cups", grams: pick.gramWeight! * 2 };
  return { label: pick.disseminationText!, grams: pick.gramWeight! };
}
