"use client";
// FOODS: your library (one entry per barcode) + barcodes waiting for a label.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, fmt } from "@/lib/api";
import type { Food } from "@/lib/types";

const SOURCE: Record<string, string> = { usda: "USDA", label: "Label", manual: "Manual" };

export default function Foods() {
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [pending, setPending] = useState<{ barcode: string }[]>([]);

  const loadPending = () => api("/api/pending").then(setPending).catch(() => {});
  useEffect(() => { loadPending(); }, []);
  useEffect(() => {
    const t = setTimeout(() => api<Food[]>(`/api/foods?q=${encodeURIComponent(q)}`).then(setFoods).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);

  async function dismiss(barcode: string) {
    await api(`/api/pending?barcode=${barcode}`, { method: "DELETE" });
    loadPending();
  }

  return (
    <>
      <div className="row between">
        <h1>Foods</h1>
        <Link href="/foods/new" className="btn" style={{ padding: "8px 14px" }}>+ New</Link>
      </div>

      {pending.length > 0 && (
        <>
          <h2>Needs label · {pending.length}</h2>
          <div className="notice small" style={{ marginBottom: 8 }}>
            Send Claude a photo of each label and say “Save this to Hungry Kalorie.” Or type it in yourself.
          </div>
          <div className="list">
            {pending.map((p) => (
              <div className="item" key={p.barcode}>
                <div className="grow">{p.barcode}</div>
                <Link href={`/foods/new?barcode=${p.barcode}`}>Type in</Link>
                <button className="icon-btn" aria-label="Dismiss" onClick={() => dismiss(p.barcode)}>✕</button>
              </div>
            ))}
          </div>
        </>
      )}

      <h2>Library</h2>
      <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      {foods && foods.length === 0 && <div className="muted small">No foods yet.</div>}
      {foods && foods.length > 0 && (
        <div className="list">
          {foods.map((f) => (
            <Link className="item" key={f.id} href={`/foods/${f.id}`}>
              <div className="grow">
                <div className="ellipsis">{f.name}</div>
                <span className="muted small">{f.brand ? `${f.brand} · ` : ""}{f.serving_desc} · {SOURCE[f.source] ?? f.source}</span>
              </div>
              <span className="kcal">{fmt(f.calories)}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
