"use client";
// Bottom sheet: pick servings + meal, then add to the log.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, mealForNow } from "@/lib/api";
import { MEALS, type FoodInput, type Macros, type Meal } from "@/lib/types";
import { NutriGrid } from "./Nutrition";

export type Loggable =
  | { kind: "food"; id: number; name: string; brand?: string | null; serving_desc: string; macros: Macros }
  | { kind: "recipe"; id: number; name: string; brand?: null; serving_desc: string; macros: Macros }
  // A food we found (USDA) but haven't saved yet — saved to your library when you log it
  | { kind: "new-food"; food: FoodInput; name: string; brand?: string | null; serving_desc: string; macros: Macros };

export default function LogSheet({
  item, day, defaultMeal, onClose,
}: { item: Loggable; day?: string; defaultMeal?: Meal; onClose: () => void }) {
  const router = useRouter();
  const per100 = item.serving_desc === "100 g";
  const [servings, setServings] = useState(per100 ? "100" : "1");
  const [meal, setMeal] = useState<Meal>(defaultMeal ?? mealForNow());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // For per-100 g foods you type grams; everything else is servings.
  const mult = (parseFloat(servings) || 0) / (per100 ? 100 : 1);

  async function save() {
    setBusy(true); setErr("");
    try {
      let body: any = { day, meal, servings: mult };
      if (item.kind === "food") body.food_id = item.id;
      else if (item.kind === "recipe") body.recipe_id = item.id;
      else {
        const saved = await api("/api/foods", { body: item.food });
        body.food_id = saved.id;
      }
      await api("/api/log", { body });
      router.push(day ? `/?date=${day}` : "/");
    } catch (e: any) {
      setErr(e.message); setBusy(false);
    }
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet stack" onClick={(e) => e.stopPropagation()}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 18 }}>{item.name}</div>
          <div className="muted small">
            {item.brand ? `${item.brand} · ` : ""}per {item.serving_desc}
          </div>
        </div>
        <NutriGrid m={item.macros} scale={mult} />
        <div className="grid2">
          <div>
            <label>{per100 ? "Grams" : "Servings"}</label>
            <input inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} />
          </div>
          <div>
            <label>Meal</label>
            <select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
              {MEALS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
            </select>
          </div>
        </div>
        {err && <div className="error">{err}</div>}
        <button className="btn-block" disabled={busy || mult <= 0} onClick={save}>
          {busy ? "Adding…" : "Add to log"}
        </button>
        <button className="btn-block btn-ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
