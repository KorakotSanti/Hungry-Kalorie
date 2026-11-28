"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt } from "@/lib/api";
import type { Recipe } from "@/lib/types";
import { NutriGrid } from "@/components/Nutrition";
import LogSheet from "@/components/LogSheet";

export default function RecipeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [r, setR] = useState<Recipe | null>(null);
  const [logging, setLogging] = useState(false);
  useEffect(() => { api<Recipe>(`/api/recipes/${id}`).then(setR); }, [id]);

  async function remove() {
    if (!confirm("Delete this recipe?")) return;
    await api(`/api/recipes/${id}`, { method: "DELETE" });
    router.push("/recipes");
  }

  if (!r) return <div className="muted">Loading…</div>;
  return (
    <>
      <h1>{r.name}</h1>
      <div className="card stack">
        <div className="muted small">Per serving · makes {fmt(r.servings, 1)}</div>
        <NutriGrid m={r} />
        <button className="btn-block" onClick={() => setLogging(true)}>Log a serving</button>
      </div>

      <h2>Ingredients</h2>
      <div className="list">
        {r.ingredients.map((ing, i) => (
          <div className="item" key={i}>
            <div className="grow">{ing.item}</div>
            {ing.amount && <span className="muted">{ing.amount}</span>}
          </div>
        ))}
      </div>

      {r.instructions && (<><h2>Steps</h2><div className="card" style={{ whiteSpace: "pre-wrap" }}>{r.instructions}</div></>)}
      {r.notes && (<><h2>Notes</h2><div className="card small" style={{ whiteSpace: "pre-wrap" }}>{r.notes}</div></>)}
      {r.source_url && (
        <p className="small">Source: <a href={r.source_url} target="_blank" rel="noreferrer">{r.source_url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a></p>
      )}
      <button className="btn-danger btn-block" style={{ marginTop: 16 }} onClick={remove}>Delete recipe</button>

      {logging && (
        <LogSheet item={{ kind: "recipe", id: r.id, name: r.name, serving_desc: "1 serving", macros: r }} onClose={() => setLogging(false)} />
      )}
    </>
  );
}
