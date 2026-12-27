"use client";
// Create or edit a food. Type values exactly as printed on the label (per serving).
import { useState } from "react";
import { EXTRA_NUTRIENTS } from "@/lib/nutrients";
import type { FoodInput } from "@/lib/types";

type Props = {
  initial?: Partial<FoodInput>;
  submitLabel: string;
  onSubmit: (f: Partial<FoodInput>) => Promise<void>;
};

const fields: [keyof FoodInput, string, string][] = [
  ["calories", "Calories", "kcal"],
  ["protein_g", "Protein", "g"],
  ["carbs_g", "Total carbs", "g"],
  ["fat_g", "Total fat", "g"],
  ["fiber_g", "Fiber", "g"],
  ["sugar_g", "Sugars", "g"],
  ["sodium_mg", "Sodium", "mg"],
];

export default function FoodForm({ initial = {}, submitLabel, onSubmit }: Props) {
  const [f, setF] = useState<Record<string, any>>({ serving_desc: "", ...initial });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await onSubmit({ ...f, source: f.source === "usda" ? "usda" : f.source || "manual" });
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div><label>Name</label><input required value={f.name ?? ""} onChange={set("name")} placeholder="Greek yogurt, plain" /></div>
      <div className="grid2">
        <div><label>Brand</label><input value={f.brand ?? ""} onChange={set("brand")} /></div>
        <div><label>Barcode</label><input inputMode="numeric" value={f.barcode ?? ""} onChange={set("barcode")} /></div>
      </div>
      <div><label>Serving size as printed (include the grams to log by weight)</label><input required value={f.serving_desc ?? ""} onChange={set("serving_desc")} placeholder="2/3 cup (55 g)" /></div>
      <div className="grid2">
        {fields.map(([k, label, unit]) => (
          <div key={k}>
            <label>{label} ({unit})</label>
            <input
              inputMode="decimal"
              required={["calories", "protein_g", "carbs_g", "fat_g"].includes(k)}
              value={f[k] ?? ""}
              onChange={set(k)}
            />
          </div>
        ))}
      </div>
      <button type="button" className="link" aria-expanded={more} onClick={() => setMore((v) => !v)}>
        {more ? "Hide other nutrients" : "Add vitamins, minerals & fats"}
      </button>
      {more ? (
        <div className="grid2">
          {EXTRA_NUTRIENTS.map((n) => (
            <div key={n.key}>
              <label htmlFor={`n-${n.key}`}>{n.label} ({n.unit})</label>
              <input id={`n-${n.key}`} inputMode="decimal" value={f.nutrients?.[n.key] ?? ""}
                onChange={(e) => { const v = e.target.value; setF((cur) => ({ ...cur, nutrients: { ...cur.nutrients, [n.key]: v } })); }} />
            </div>
          ))}
        </div>
      ) : null}
      {err && <div className="error">{err}</div>}
      <button className="btn-block" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
    </form>
  );
}
