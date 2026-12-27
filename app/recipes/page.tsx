"use client";
// RECIPES: ones you build yourself, plus ones Claude saves from the web and social media.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, fmt } from "@/lib/api";
import type { Recipe } from "@/lib/types";
import { MacroLine } from "@/components/Nutrition";

export default function Recipes() {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Recipe[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => api<Recipe[]>(`/api/recipes?q=${encodeURIComponent(q)}`).then(setList).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <>
      <div className="row between">
        <h1>Recipes</h1>
        <Link href="/recipes/new" className="btn" style={{ padding: "8px 14px" }}>+ New</Link>
      </div>
      <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      {list && list.length === 0 && !q && (
        <div className="card stack">
          <div style={{ fontWeight: 700 }}>No recipes yet</div>
          <div className="small">Tap <b>+ New</b> to build one as you cook. Or in the Claude app (with the Hungry Kalorie connector on), try:</div>
          <div className="small muted">“Find me a high-protein chicken dinner under 600 calories and save it to Hungry Kalorie.”</div>
          <div className="small muted">“Here's a TikTok recipe I liked: [paste link or caption]. Work out the macros and save it.”</div>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="list">
          {list.map((r) => (
            <Link className="item" key={r.id} href={`/recipes/${r.id}`}>
              <div className="grow">
                <div className="ellipsis">{r.name}</div>
                <MacroLine m={r} /> <span className="muted small">· {fmt(r.servings, 1)} servings</span>
              </div>
              <span className="kcal">{fmt(r.calories)}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
