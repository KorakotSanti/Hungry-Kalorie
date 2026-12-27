"use client";
// Pick one food by search or barcode scan (used for recipe ingredients).
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/api";
import type { Food, FoodInput } from "@/lib/types";
import AddTabs, { Scanner, type AddMode } from "./AddTabs";
import UsdaSearch from "./UsdaSearch";

export default function FoodPicker({ onPick, onClose }: { onPick: (f: FoodInput) => void; onClose: () => void }) {
  const [mode, setMode] = useState<AddMode>("search");
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[] | null>(null);

  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      api<Food[]>(`/api/foods?q=${encodeURIComponent(q)}`).then((f) => { if (!stale) setFoods(f); }).catch(() => {});
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);

  return (
    <>
      <div className="row between">
        <h2 style={{ marginTop: 0 }}>Add ingredient</h2>
        <button type="button" className="link" onClick={onClose}>Cancel</button>
      </div>
      <AddTabs mode={mode} onChange={setMode} />
      {mode === "scan" ? <Scanner actionLabel="Add to recipe" onPick={onPick} /> : (
      <>
      <input autoFocus aria-label="Search foods" placeholder="Search your foods or USDA" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim().length > 1 ? <UsdaSearch key={q} q={q} onPick={onPick} /> : null}
      <h2>{q ? "My foods" : "Recent foods"}</h2>
      {foods === null ? null : foods.length === 0 ? (
        <div className="muted small">{q ? "Nothing in your library matches." : "Your library is empty. Search USDA above."}</div>
      ) : (
        <div className="list">
          {foods.map((f) => (
            <button type="button" className="item" key={f.id} onClick={() => onPick(f)}>
              <div className="grow">
                <div className="ellipsis">{f.name}</div>
                <span className="muted small">{f.brand ? `${f.brand} · ` : ""}{f.serving_desc}</span>
              </div>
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
