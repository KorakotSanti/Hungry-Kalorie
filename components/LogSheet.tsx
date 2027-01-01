"use client";
// Bottom sheet: pick an amount in any unit + meal, then add to the log.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt, mealForNow } from "@/lib/api";
import { dishWeight, gramsPerServing, uncookedWeight } from "@/lib/recipe";
import { MEALS, type Food, type FoodInput, type Macros, type Meal, type Recipe } from "@/lib/types";
import { convert, isWeight, parseAmount, servingSizes, toServings, withWeight, type ServingSizes, type Unit } from "@/lib/units";
import { NutriGrid } from "./Nutrition";
import UnitSelect, { ServingWeight } from "./UnitSelect";

export type Loggable =
  | { kind: "food"; id: number; name: string; brand?: string | null; serving_desc: string; macros: Macros }
  | { kind: "recipe"; id: number; name: string; brand?: null; serving_desc: string; macros: Macros; grams?: number | null; weightNote?: string }
  // A food we found (USDA) but haven't saved yet — saved to your library when you log it
  | { kind: "new-food"; food: FoodInput; name: string; brand?: string | null; serving_desc: string; macros: Macros };

export function recipeLoggable(r: Recipe): Loggable {
  const grams = gramsPerServing(r);
  const uncooked = !!grams && !dishWeight(r)?.cooked;
  const { missing } = uncookedWeight(r.ingredients);
  return {
    kind: "recipe", id: r.id, name: r.name, macros: r, grams,
    serving_desc: grams ? `serving (${fmt(grams)} g${uncooked ? " uncooked" : ""})` : "1 serving",
    weightNote: uncooked ? "Grams here are the uncooked weight. If it's already cooked, log servings, or add the cooked weight to the recipe."
      : grams || !missing.length ? undefined
      : `To log this by weight, edit the recipe and add the cooked weight or a weight for ${missing.join(", ")}.`,
  };
}

export const foodLoggable = (f: Food | FoodInput): Loggable => {
  const base = { name: f.name, brand: f.brand, serving_desc: f.serving_desc, macros: f };
  return "id" in f ? { kind: "food", id: f.id, ...base } : { kind: "new-food", food: f, ...base };
};

export default function LogSheet({
  item, day, defaultMeal, onClose,
}: { item: Loggable; day?: string; defaultMeal?: Meal; onClose: () => void }) {
  const router = useRouter();
  const recipe = item.kind === "recipe";
  const known: ServingSizes = recipe ? { g: item.grams ?? undefined } : servingSizes(item.serving_desc);
  const per100 = item.serving_desc === "100 g";
  const [unit, setUnit] = useState<Unit>(per100 ? "g" : "serving");
  const [amount, setAmount] = useState(per100 ? "100" : "1");
  const [weighs, setWeighs] = useState(""); // grams in one serving, when the label doesn't say
  const [meal, setMeal] = useState<Meal>(defaultMeal ?? mealForNow());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const askWeight = isWeight(unit) && !known.g;
  const sizes: ServingSizes = askWeight ? { ...known, g: parseAmount(weighs) || undefined } : known;
  const mult = toServings(parseAmount(amount), unit, sizes);

  function changeUnit(to: Unit) {
    // Keep the same portion when we can work it out; otherwise start blank
    const same = convert(parseAmount(amount), unit, to, sizes);
    setAmount(same ? String(same) : "");
    setUnit(to);
  }

  async function save() {
    setBusy(true); setErr("");
    try {
      const body: any = { day, meal, servings: mult };
      if (unit !== "serving") body.amount = `${parseAmount(amount)} ${unit}`;
      // Remember the weight on the food, so it's never asked again
      const serving_desc = askWeight ? withWeight(item.serving_desc, parseAmount(weighs)) : item.serving_desc;
      if (item.kind === "food") {
        if (askWeight) await api(`/api/foods/${item.id}`, { method: "PUT", body: { serving_desc } });
        body.food_id = item.id;
      }
      else if (item.kind === "recipe") body.recipe_id = item.id;
      else {
        const saved = await api("/api/foods", { body: { ...item.food, serving_desc } });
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
        <div>
          <label htmlFor="log-amount">Amount</label>
          <div className="grid2">
            <input id="log-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <UnitSelect aria-label="Unit" value={unit} sizes={known} weight={!recipe || !!known.g} onChange={changeUnit}
              serving={recipe ? "servings" : `× ${item.serving_desc}`} />
          </div>
          {recipe && item.weightNote ? <div className="muted small" style={{ marginTop: 6 }}>{item.weightNote}</div> : null}
          {askWeight ? <ServingWeight id="log-weighs" desc={item.serving_desc} value={weighs} onChange={setWeighs} /> : null}
        </div>
        <div>
          <label htmlFor="log-meal">Meal</label>
          <select id="log-meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEALS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
          </select>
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
