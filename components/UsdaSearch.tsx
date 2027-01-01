"use client";
// "Search USDA" button + results. Typos are corrected on the server.
// Give it key={query} so results clear when the search text changes.
import { useState } from "react";
import { api, fmt } from "@/lib/api";
import type { FoodInput } from "@/lib/types";

type Result = { foods: FoodInput[]; corrected: string | null };

export default function UsdaSearch({ q, dishes = false, onPick }: { q: string; dishes?: boolean; onPick: (f: FoodInput) => void }) {
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function search(exact = false) {
    setBusy(true); setErr("");
    try { setRes(await api<Result>(`/api/usda?q=${encodeURIComponent(q)}${exact ? "&exact=1" : ""}${dishes ? "&dishes=1" : ""}`)); }
    catch (e: any) { setErr(`USDA search failed: ${e.message}`); }
    setBusy(false);
  }

  return (
    <>
      <h2>{dishes ? "Dishes and basic foods" : "USDA whole foods"}</h2>
      {err ? <div className="error" style={{ marginBottom: 8 }}>{err}</div> : null}
      {res === null ? (
        <button type="button" className="btn-ghost btn-block" onClick={() => search()} disabled={busy}>
          {busy ? "Searching…" : `Search USDA for “${q}”`}
        </button>
      ) : (
        <>
          {res.corrected ? (
            <div className="small" style={{ marginBottom: 8 }}>
              Showing results for <b>{res.corrected}</b>.{" "}
              {dishes ? null : <button type="button" className="link" disabled={busy} onClick={() => search(true)}>Search “{q}” instead</button>}
            </div>
          ) : null}
          {res.foods.length === 0 ? (
            <div className="muted small">{dishes ? `Nothing found for “${q}”. Try a simpler name, add its main parts, or type in the calories.` : "No USDA matches."}</div>
          ) : (
            <div className="list">
              {res.foods.map((f) => (
                <button type="button" className="item" key={f.source_ref} onClick={() => onPick(f)}>
                  <div className="grow"><div className="ellipsis">{f.name}</div><span className="muted small">{dishes ? f.serving_desc : "per 100 g"}</span></div>
                  <span className="kcal">{fmt(f.calories)}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
