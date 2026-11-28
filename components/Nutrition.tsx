import { fmt } from "@/lib/api";
import type { Macros } from "@/lib/types";

// Four-number summary used on food cards and recipes.
export function NutriGrid({ m, scale = 1 }: { m: Macros; scale?: number }) {
  return (
    <div className="nutri">
      <div><b>{fmt(m.calories * scale)}</b><span>kcal</span></div>
      <div><b style={{ color: "var(--protein)" }}>{fmt(m.protein_g * scale, 1)}</b><span>protein g</span></div>
      <div><b style={{ color: "var(--carbs)" }}>{fmt(m.carbs_g * scale, 1)}</b><span>carbs g</span></div>
      <div><b style={{ color: "var(--fat)" }}>{fmt(m.fat_g * scale, 1)}</b><span>fat g</span></div>
    </div>
  );
}

export function MacroLine({ m }: { m: Macros }) {
  return (
    <span className="muted small">
      P {fmt(m.protein_g)} · C {fmt(m.carbs_g)} · F {fmt(m.fat_g)}
    </span>
  );
}
