"use client";
// Build a recipe while you cook: weigh ingredients in, weigh the finished dish, choose a serving size.
// Unsaved work is kept on this device, so locking the phone or closing the app loses nothing.
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/api";
import { allNutrients, sumNutrients } from "@/lib/nutrients";
import { dishWeight, gramsPerServing, ingredientServings, perServing, recipeTotals, servingsOf, uncookedWeight } from "@/lib/recipe";
import { convert, defaultUnit, isWeight, parseAmount as val, servingSizes, withWeight, type Unit } from "@/lib/units";
import type { Food, FoodInput, Ingredient, Recipe, RecipeInput } from "@/lib/types";
import FoodPicker from "./FoodPicker";
import NutrientTable from "./NutrientTable";
import { MacroLine, NutriGrid } from "./Nutrition";
import UnitSelect, { ServingWeight } from "./UnitSelect";

// qty / weighs = raw text while typing. weighs = grams in one serving, when the label doesn't say.
type Row = Ingredient & { id: number; qty: string; weighs?: string; food_id?: number };
type Draft = {
  name: string; rows: Row[]; cooked: string;
  mode: "count" | "weight"; count: string; weight: string;
  instructions: string; notes: string;
};

const noGrams = (r: Row) => !!r.per && !servingSizes(r.serving_desc ?? "").g;
const asksWeight = (r: Row) => noGrams(r) && isWeight(r.unit ?? "serving");

// The row as it will be saved
function toIngredient({ id: _id, qty, weighs, food_id: _food, ...ing }: Row): Ingredient {
  if (!ing.per) return ing;
  return { ...ing, quantity: val(qty), serving_desc: withWeight(ing.serving_desc ?? "1 serving", val(weighs ?? "")) };
}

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

  function add(f: Food | FoodInput) {
    const unit = defaultUnit(servingSizes(f.serving_desc));
    change((c) => ({
      rows: [...c.rows, {
        id: Math.max(-1, ...c.rows.map((r) => r.id)) + 1,
        item: f.brand ? `${f.name} (${f.brand})` : f.name,
        food_id: "id" in f ? f.id : undefined,
        serving_desc: f.serving_desc, unit, qty: unit === "serving" ? "1" : "",
        per: { calories: f.calories, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, nutrients: allNutrients(f) },
      }],
    }));
    setPicking(false);
  }

  const ingredients: Ingredient[] = d.rows.map(toIngredient);
  const sizing = {
    servings: val(d.count),
    cooked_weight_g: val(d.cooked) || null,
    serving_g: d.mode === "weight" ? val(d.weight) || null : null,
    ingredients,
  };
  const dish = dishWeight(sizing);
  const unknown = uncookedWeight(ingredients).missing;
  const needsWeight = d.mode === "weight" && !(dish && sizing.serving_g);
  const servings = needsWeight ? 0 : servingsOf(sizing);
  const total = recipeTotals(ingredients);
  const each = perServing(total, servings);
  const eachGrams = gramsPerServing(sizing);

  const missing = d.rows.find((r) => r.per && !val(r.qty));
  const unweighed = d.rows.find((r) => asksWeight(r) && !val(r.weighs ?? ""));

  function changeUnit(r: Row, to: Unit) {
    // Keep the same portion when we can work it out; otherwise start blank
    const same = convert(val(r.qty), r.unit ?? "serving", to, servingSizes(toIngredient(r).serving_desc ?? ""));
    setRow(r.id, { unit: to, qty: same ? String(same) : "" });
  }
  const problem = !d.name.trim() ? "Give it a name to save."
    : !d.rows.length ? "Add at least one ingredient."
    : missing ? `Enter an amount for ${missing.item}.`
    : unweighed ? `Enter what one serving of ${unweighed.item} weighs.`
    : needsWeight ? !dish ? "Enter the cooked weight, or a weight for every ingredient." : "Enter the serving size in grams."
    : servings <= 0 ? "Enter how many servings it makes." : "";

  async function save() {
    setBusy(true); setErr("");
    try {
      await onSave({
        name: d.name, ...sizing, servings,
        instructions: d.instructions, notes: d.notes,
      });
      forget();
      // Remember serving weights on the foods themselves. The recipe is already saved, so a failure here is harmless.
      for (const r of d.rows) {
        if (r.food_id && val(r.weighs ?? "")) {
          api(`/api/foods/${r.food_id}`, { method: "PUT", body: { serving_desc: toIngredient(r).serving_desc } }).catch(() => {});
        }
      }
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
                {r.per ? <span className="kcal">{val(r.qty) ? `${fmt(r.per.calories * ingredientServings(toIngredient(r)))} kcal` : "–"}</span> : <span className="muted small">{r.amount} · no nutrition</span>}
                <button type="button" className="icon-btn" aria-label={`Remove ${r.item}`}
                  onClick={() => change((c) => ({ rows: c.rows.filter((x) => x.id !== r.id) }))}>✕</button>
              </div>
              {r.per ? (
                <>
                  <div className="grid2">
                    <input inputMode="decimal" aria-label={`Amount of ${r.item}`} placeholder="Amount" value={r.qty}
                      onChange={(e) => setRow(r.id, { qty: e.target.value })} />
                    <UnitSelect aria-label={`Unit for ${r.item}`} value={r.unit ?? "serving"} sizes={servingSizes(r.serving_desc ?? "")}
                      serving={`× ${r.serving_desc}`} onChange={(u) => changeUnit(r, u)} />
                  </div>
                  {asksWeight(r) || (noGrams(r) && !sizing.cooked_weight_g) ? (
                    <ServingWeight id={`weighs-${r.id}`} desc={r.serving_desc ?? "serving"} value={r.weighs ?? ""} onChange={(weighs) => setRow(r.id, { weighs })} />
                  ) : null}
                </>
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
        {d.rows.length && !sizing.cooked_weight_g ? (
          <div className="muted small" style={{ marginTop: 6 }}>
            {dish ? `Using the uncooked weight, ${fmt(dish.grams)} g. Food changes weight as it cooks, so weighing the finished dish is more accurate.`
              : `To log by weight without this, add an amount and weight for ${unknown.join(", ")}.`}
          </div>
        ) : null}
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
            {eachGrams ? <div className="muted small" style={{ marginTop: 6 }}>{fmt(eachGrams)} g {dish?.cooked ? "" : "uncooked "}per serving</div> : null}
          </div>
        ) : (
          <div>
            <label htmlFor="r-weight">One serving is (g)</label>
            <input id="r-weight" inputMode="decimal" value={d.weight} onChange={(e) => { const weight = e.target.value; change(() => ({ weight })); }} />
            <div className="muted small" style={{ marginTop: 6 }}>
              {needsWeight ? dish ? "Enter a number above 0." : "Needs a cooked weight, or a weight for every ingredient." : `Makes ${fmt(servings, 1)} servings`}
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
