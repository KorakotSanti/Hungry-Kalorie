"use client";
// Build a recipe while you cook: weigh ingredients in, weigh the finished dish, choose a serving size.
// Unsaved work is kept on this device, so locking the phone or closing the app loses nothing.
import { useEffect, useState } from "react";
import { fmt } from "@/lib/api";
import { allNutrients, sumNutrients } from "@/lib/nutrients";
import { amountText, gramsPerServing, ingredientServings, perServing, recipeTotals, servingsOf, unitsFor, type IngredientUnit } from "@/lib/recipe";
import type { FoodInput, Ingredient, Recipe, RecipeInput } from "@/lib/types";
import FoodPicker from "./FoodPicker";
import NutrientTable from "./NutrientTable";
import { MacroLine, NutriGrid } from "./Nutrition";

type Row = Ingredient & { id: number; qty: string }; // qty = raw text while typing
type Draft = {
  name: string; rows: Row[]; cooked: string;
  mode: "count" | "weight"; count: string; weight: string;
  instructions: string; notes: string;
};

const val = (s: string) => { const n = parseFloat(s.replace(",", ".")); return n > 0 ? n : 0; };

function fromRecipe(r?: Recipe): Draft {
  return {
    name: r?.name ?? "",
    rows: (r?.ingredients ?? []).map((i, id) => ({ ...i, id, qty: String(i.quantity ?? "") })),
    cooked: r?.cooked_weight_g ? String(r.cooked_weight_g) : "",
    mode: r?.serving_g ? "weight" : "count",
    count: r && !r.serving_g ? String(r.servings) : "4",
    weight: r?.serving_g ? String(r.serving_g) : "100",
    instructions: r?.instructions ?? "",
    notes: r?.notes ?? "",
  };
}

const unitLabel = (u: IngredientUnit, desc = "serving") => (u === "serving" ? `× ${desc}` : u);

export default function RecipeBuilder({ initial, onSave }: { initial?: Recipe; onSave: (r: Partial<RecipeInput>) => Promise<void> }) {
  const storeKey = `recipe-draft-${initial?.id ?? "new"}`;
  const [d, setD] = useState<Draft>(() => fromRecipe(initial));
  const [touched, setTouched] = useState(false);
  const [restored, setRestored] = useState(false);
  const [picking, setPicking] = useState(false);
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Read after mount: the server render can't see this device's storage.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) { setD(JSON.parse(saved)); setTouched(true); setRestored(true); }
    } catch { /* private mode or a broken draft: start fresh */ }
  }, [storeKey]);
  useEffect(() => {
    if (!touched) return;
    try { localStorage.setItem(storeKey, JSON.stringify(d)); } catch { /* storage unavailable */ }
  }, [d, touched, storeKey]);

  const change = (patch: (d: Draft) => Partial<Draft>) => { setTouched(true); setD((cur) => ({ ...cur, ...patch(cur) })); };
  const setRow = (id: number, patch: Partial<Row>) => change((c) => ({ rows: c.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const forget = () => { try { localStorage.removeItem(storeKey); } catch { /* storage unavailable */ } };

  function discard() {
    if (!confirm("Throw away these unsaved changes?")) return;
    forget(); setTouched(false); setRestored(false); setD(fromRecipe(initial));
  }

  function add(f: FoodInput) {
    const unit = unitsFor(f.serving_desc)[0];
    change((c) => ({
      rows: [...c.rows, {
        id: Math.max(-1, ...c.rows.map((r) => r.id)) + 1,
        item: f.brand ? `${f.name} (${f.brand})` : f.name,
        serving_desc: f.serving_desc, unit, qty: unit === "serving" ? "1" : "",
        per: { calories: f.calories, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, nutrients: allNutrients(f) },
      }],
    }));
    setPicking(false);
  }

  const ingredients: Ingredient[] = d.rows.map(({ id: _id, qty, ...ing }) => (ing.per ? { ...ing, quantity: val(qty) } : ing));
  const sizing = {
    servings: val(d.count),
    cooked_weight_g: val(d.cooked) || null,
    serving_g: d.mode === "weight" ? val(d.weight) || null : null,
  };
  const needsWeight = d.mode === "weight" && !(sizing.cooked_weight_g && sizing.serving_g);
  const servings = needsWeight ? 0 : servingsOf(sizing);
  const total = recipeTotals(ingredients);
  const each = perServing(total, servings);
  const eachGrams = gramsPerServing(sizing);

  const missing = d.rows.find((r) => r.per && !val(r.qty));
  const problem = !d.name.trim() ? "Give it a name to save."
    : !d.rows.length ? "Add at least one ingredient."
    : missing ? `Enter an amount for ${missing.item}.`
    : needsWeight ? "Enter the cooked weight and the serving size in grams."
    : servings <= 0 ? "Enter how many servings it makes." : "";

  async function save() {
    setBusy(true); setErr("");
    try {
      await onSave({
        name: d.name, ingredients, ...sizing, servings,
        instructions: d.instructions, notes: d.notes,
      });
      forget();
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  if (picking) return <FoodPicker onPick={add} onClose={() => setPicking(false)} />;

  return (
    <>
      {restored ? (
        <div className="notice good small row between" style={{ marginBottom: 12 }}>
          <span>Picked up where you left off.</span>
          <button type="button" className="link" onClick={discard}>{initial ? "Undo changes" : "Start over"}</button>
        </div>
      ) : null}

      <label htmlFor="r-name">Name</label>
      <input id="r-name" value={d.name} placeholder="Chicken chili" onChange={(e) => { const name = e.target.value; change(() => ({ name })); }} />

      <h2>Ingredients{d.rows.length ? ` · ${fmt(total.calories)} kcal total` : ""}</h2>
      {d.rows.length > 0 ? (
        <div className="list" style={{ marginBottom: 10 }}>
          {d.rows.map((r) => (
            <div className="item ing" key={r.id}>
              <div className="row">
                <div className="grow">
                  {r.item}
                  {r.per ? (
                    <div className="muted small">{fmt(r.per.calories)} kcal per {r.serving_desc} · <MacroLine m={r.per} /></div>
                  ) : null}
                </div>
                {r.per ? <span className="kcal">{val(r.qty) ? `${fmt(r.per.calories * ingredientServings({ ...r, quantity: val(r.qty) }))} kcal` : "–"}</span> : <span className="muted small">{r.amount} · no nutrition</span>}
                <button type="button" className="icon-btn" aria-label={`Remove ${r.item}`}
                  onClick={() => change((c) => ({ rows: c.rows.filter((x) => x.id !== r.id) }))}>✕</button>
              </div>
              {r.per ? (
                <div className="grid2">
                  <input inputMode="decimal" aria-label={`Amount of ${r.item}`} placeholder="Amount" value={r.qty}
                    onChange={(e) => setRow(r.id, { qty: e.target.value })} />
                  <select aria-label={`Unit for ${r.item}`} value={r.unit} onChange={(e) => setRow(r.id, { unit: e.target.value as IngredientUnit })}>
                    {unitsFor(r.serving_desc ?? "").map((u) => <option key={u} value={u}>{unitLabel(u, r.serving_desc)}</option>)}
                  </select>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <button type="button" className="btn-ghost btn-block" onClick={() => setPicking(true)}>+ Add ingredient</button>

      <h2>Cooked weight</h2>
      <div className="card">
        <label htmlFor="r-cooked">Finished dish, in grams (without the pot)</label>
        <input id="r-cooked" inputMode="decimal" value={d.cooked} placeholder="Weigh it when it's done"
          onChange={(e) => { const cooked = e.target.value; change(() => ({ cooked })); }} />
      </div>

      <h2>Serving size</h2>
      <div className="card stack">
        <div className="seg" role="group" aria-label="How to set the serving size">
          <button type="button" aria-pressed={d.mode === "count"} onClick={() => change(() => ({ mode: "count" }))}>Number of servings</button>
          <button type="button" aria-pressed={d.mode === "weight"} onClick={() => change(() => ({ mode: "weight" }))}>Grams per serving</button>
        </div>
        {d.mode === "count" ? (
          <div>
            <label htmlFor="r-count">This recipe makes</label>
            <input id="r-count" inputMode="decimal" value={d.count} onChange={(e) => { const count = e.target.value; change(() => ({ count })); }} />
            {eachGrams ? <div className="muted small" style={{ marginTop: 6 }}>{fmt(eachGrams)} g per serving</div> : null}
          </div>
        ) : (
          <div>
            <label htmlFor="r-weight">One serving is (g)</label>
            <input id="r-weight" inputMode="decimal" value={d.weight} onChange={(e) => { const weight = e.target.value; change(() => ({ weight })); }} />
            <div className="muted small" style={{ marginTop: 6 }}>
              {needsWeight ? "Needs the cooked weight above." : `Makes ${fmt(servings, 1)} servings`}
            </div>
          </div>
        )}
      </div>

      {d.rows.length > 0 && servings > 0 ? (
        <>
          <h2>Per serving</h2>
          <div className="card stack">
            <NutriGrid m={each} />
            <button type="button" className="link" aria-expanded={details} onClick={() => setDetails((v) => !v)}>{details ? "Hide full nutrition" : "Full nutrition"}</button>
            {details ? <NutrientTable macros={each} nutrients={sumNutrients([each.nutrients])} /> : null}
          </div>
        </>
      ) : null}

      <h2>Optional</h2>
      <div className="stack">
        <div><label htmlFor="r-steps">Steps</label><textarea id="r-steps" rows={4} value={d.instructions} onChange={(e) => { const instructions = e.target.value; change(() => ({ instructions })); }} /></div>
        <div><label htmlFor="r-notes">Notes</label><textarea id="r-notes" rows={2} value={d.notes} onChange={(e) => { const notes = e.target.value; change(() => ({ notes })); }} /></div>
        {err ? <div className="error">{err}</div> : null}
        {problem ? <div className="muted small">{problem}</div> : null}
        <button type="button" className="btn-block" disabled={busy || !!problem} onClick={save}>{busy ? "Saving…" : "Save recipe"}</button>
      </div>
    </>
  );
}
