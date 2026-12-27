"use client";
// Bottom sheet: pick servings + meal, then add to the log.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt, mealForNow } from "@/lib/api";
import { gramsPerServing } from "@/lib/recipe";
import { MEALS, type Food, type FoodInput, type Macros, type Meal, type Recipe } from "@/lib/types";
import { NutriGrid } from "./Nutrition";

export type Loggable =
  | { kind: "food"; id: number; name: string; brand?: string | null; serving_desc: string; macros: Macros }
  | { kind: "recipe"; id: number; name: string; brand?: null; serving_desc: string; macros: Macros; grams?: number | null }
  // A food we found (USDA) but haven't saved yet — saved to your library when you log it
  | { kind: "new-food"; food: FoodInput; name: string; brand?: string | null; serving_desc: string; macros: Macros };

export function recipeLoggable(r: Recipe): Loggable {
  const grams = gramsPerServing(r);
  return { kind: "recipe", id: r.id, name: r.name, serving_desc: grams ? `serving (${fmt(grams)} g)` : "1 serving", macros: r, grams };
}

export const foodLoggable = (f: Food | FoodInput): Loggable => {
  const base = { name: f.name, brand: f.brand, serving_desc: f.serving_desc, macros: f };
  return "id" in f ? { kind: "food", id: f.id, ...base } : { kind: "new-food", food: f, ...base };
};

export default function LogSheet({
  item, day, defaultMeal, onClose,
}: { item: Loggable; day?: string; defaultMeal?: Meal; onClose: () => void }) {
  const router = useRouter();
  const per100 = item.serving_desc === "100 g";
  // Recipes with a cooked weight can be logged by what's on your plate, in grams.
  const grams = per100 ? 100 : item.kind === "recipe" ? item.grams ?? null : null;
  const [byWeight, setByWeight] = useState(per100);
  const [amount, setAmount] = useState(per100 ? "100" : "1");
  const [meal, setMeal] = useState<Meal>(defaultMeal ?? mealForNow());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const mult = (parseFloat(amount) || 0) / (byWeight && grams ? grams : 1);

  function switchUnit(toWeight: boolean) {
    if (toWeight === byWeight || !grams) return;
    // Keep the same portion when changing units
    setAmount(String(Math.round((toWeight ? mult * grams : mult) * 100) / 100));
    setByWeight(toWeight);
  }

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
        {grams && !per100 ? (
          <div className="seg" role="group" aria-label="Log by">
            <button aria-pressed={!byWeight} onClick={() => switchUnit(false)}>Servings</button>
            <button aria-pressed={byWeight} onClick={() => switchUnit(true)}>Grams</button>
          </div>
        ) : null}
        <div className="grid2">
          <div>
            <label htmlFor="log-amount">{byWeight ? "Grams" : "Servings"}</label>
            <input id="log-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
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
