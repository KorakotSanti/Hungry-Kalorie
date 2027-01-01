"use client";
// Full screen: pick an amount and meal, see what it does to your day, then add it to the log.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt, localToday, mealForNow } from "@/lib/api";
import { allNutrients, scaleNutrients, type HasNutrients } from "@/lib/nutrients";
import { dishWeight, gramsPerServing, uncookedWeight } from "@/lib/recipe";
import { MEALS, type Day, type Food, type FoodInput, type Macros, type Meal, type Recipe } from "@/lib/types";
import { convert, isWeight, parseAmount, servingSizes, toServings, withWeight, type ServingSizes, type Unit } from "@/lib/units";
import FoodSummary from "./FoodSummary";
import UnitSelect, { ServingWeight } from "./UnitSelect";

type Facts = Macros & HasNutrients;

export type Loggable =
  | { kind: "food"; id: number; name: string; brand?: string | null; serving_desc: string; macros: Facts }
  | { kind: "recipe"; id: number; name: string; brand?: null; serving_desc: string; macros: Facts; grams?: number | null; weightNote?: string }
  // A food we found (USDA) but haven't saved yet — saved to your library when you log it
  | { kind: "new-food"; food: FoodInput; name: string; brand?: string | null; serving_desc: string; macros: Facts };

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

export default function LogScreen({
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

  const [diary, setDiary] = useState<Day | null>(null);
  const [diaryFailed, setDiaryFailed] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const logDay = day ?? localToday();

  useEffect(() => {
    let gone = false;
    api<Day>(`/api/day?date=${logDay}`).then((d) => { if (!gone) setDiary(d); }).catch(() => { if (!gone) setDiaryFailed(true); });
    return () => { gone = true; };
  }, [logDay]);

  // Keep the page behind from scrolling
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    screen.current?.focus();
    return () => { document.body.style.overflow = before; };
  }, []);

  const askWeight = isWeight(unit) && !known.g;
  const sizes: ServingSizes = askWeight ? { ...known, g: parseAmount(weighs) || undefined } : known;
  const mult = toServings(parseAmount(amount), unit, sizes);

  const m = item.macros;
  const portion = {
    calories: m.calories * mult, protein_g: m.protein_g * mult, carbs_g: m.carbs_g * mult, fat_g: m.fat_g * mult,
    nutrients: scaleNutrients(allNutrients(m), mult),
  };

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
    <div className="log-screen" role="dialog" aria-modal="true" aria-labelledby="log-title" tabIndex={-1} ref={screen}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header>
        <div className="grow">
          <div id="log-title" className="log-title">{item.name}</div>
          <div className="muted small">{item.brand ? `${item.brand} · ` : ""}per {item.serving_desc}</div>
        </div>
        <button type="button" className="close-btn" aria-label="Close without logging" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <div className="log-body">
        <div className="card stack">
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
        </div>
        <FoodSummary food={portion} day={diary} dayError={diaryFailed} />
      </div>

      <footer>
        {err && <div className="error">{err}</div>}
        <button className="btn-block" disabled={busy || mult <= 0} onClick={save}>
          {busy ? "Adding…" : mult > 0 ? `Add to log · ${fmt(portion.calories)} kcal` : "Enter an amount"}
        </button>
      </footer>
    </div>
  );
}
