"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, fmt } from "@/lib/api";
import { allNutrients, sumNutrients } from "@/lib/nutrients";
import { dishWeight, gramsPerServing, isBuilt } from "@/lib/recipe";
import type { Recipe } from "@/lib/types";
import { NutriGrid } from "@/components/Nutrition";
import NutrientTable from "@/components/NutrientTable";
import LogScreen, { recipeLoggable } from "@/components/LogScreen";

export default function RecipeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [r, setR] = useState<Recipe | null>(null);
  const [logging, setLogging] = useState(false);
  const [details, setDetails] = useState(false);
  useEffect(() => { api<Recipe>(`/api/recipes/${id}`).then(setR); }, [id]);

  async function remove() {
    if (!confirm("Delete this recipe?")) return;
    await api(`/api/recipes/${id}`, { method: "DELETE" });
    router.push("/recipes");
  }

  if (!r) return <div className="muted">Loading…</div>;
  const grams = gramsPerServing(r);
  const dish = dishWeight(r);
  return (
    <>
      <div className="row between">
        <h1>{r.name}</h1>
        {isBuilt(r.ingredients) ? <Link href={`/recipes/${id}/edit`} className="btn btn-ghost" style={{ padding: "8px 14px" }}>Edit</Link> : null}
      </div>
      <div className="card stack">
        <div className="muted small">Per serving{grams ? ` (${fmt(grams)} g)` : ""} · makes {fmt(r.servings, 1)}
          {dish ? ` · ${fmt(dish.grams)} g ${dish.cooked ? "cooked" : "uncooked"}` : ""}
        </div>
        <NutriGrid m={r} />
        <button className="link" aria-expanded={details} onClick={() => setDetails((v) => !v)}>{details ? "Hide full nutrition" : "Full nutrition"}</button>
        {details ? <NutrientTable macros={r} nutrients={sumNutrients([allNutrients(r)])} /> : null}
        <button className="btn-block" onClick={() => setLogging(true)}>Log it</button>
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
        <LogScreen item={recipeLoggable(r)} onClose={() => setLogging(false)} />
      )}
    </>
  );
}
