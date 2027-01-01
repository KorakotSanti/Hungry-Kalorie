import { fmt } from "@/lib/api";
import { netCarbs } from "@/lib/macros";
import { allNutrients, type HasNutrients } from "@/lib/nutrients";
import type { Macros } from "@/lib/types";

type Food = Macros & HasNutrients;

// Net carbs, or total carbs when the food doesn't list fiber (and the label says which).
export function carbsOf(m: Food) {
  const fiber = allNutrients(m).fiber_g;
  return { grams: netCarbs(m.carbs_g, fiber), known: fiber !== undefined || m.carbs_g === 0 };
}

// Four-number summary used on food cards and recipes.
export function NutriGrid({ m, scale = 1 }: { m: Food; scale?: number }) {
  const carbs = carbsOf(m);
  return (
    <div className="nutri">
      <div><b>{fmt(m.calories * scale)}</b><span>kcal</span></div>
      <div><b style={{ color: "var(--protein)" }}>{fmt(m.protein_g * scale, 1)}</b><span>protein g</span></div>
      <div><b style={{ color: "var(--carbs)" }}>{fmt(carbs.grams * scale, 1)}</b><span>{carbs.known ? "net carbs g" : "total carbs g"}</span></div>
      <div><b style={{ color: "var(--fat)" }}>{fmt(m.fat_g * scale, 1)}</b><span>fat g</span></div>
    </div>
  );
}

export function MacroLine({ m }: { m: Food }) {
  const carbs = carbsOf(m);
  return (
    <span className="muted small">
      P {fmt(m.protein_g)} · {carbs.known ? "Net C" : "C"} {fmt(carbs.grams)} · F {fmt(m.fat_g)}
    </span>
  );
}
