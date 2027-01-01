"use client";
// SETTINGS: daily targets, adding foods, and how to connect Claude.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Targets } from "@/lib/types";

export default function Settings() {
  const [t, setT] = useState<Targets | null>(null);
  const [saved, setSaved] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => { api<Targets>("/api/targets").then(setT); setOrigin(window.location.origin); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setT(await api("/api/targets", { method: "PUT", body: t }));
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  }
  const set = (k: keyof Targets) => (e: React.ChangeEvent<HTMLInputElement>) => setT({ ...t!, [k]: e.target.value as any });

  return (
    <>
      <h1>Settings</h1>
      <h2>Daily targets</h2>
      {t && (
        <form className="card stack" onSubmit={save}>
          <div className="grid2">
            <div><label>Calories</label><input inputMode="numeric" value={t.calories} onChange={set("calories")} /></div>
            <div><label>Protein g</label><input inputMode="numeric" value={t.protein_g} onChange={set("protein_g")} /></div>
            <div><label>Net carbs g</label><input inputMode="numeric" value={t.net_carbs_g} onChange={set("net_carbs_g")} /></div>
            <div><label>Fat g</label><input inputMode="numeric" value={t.fat_g} onChange={set("fat_g")} /></div>
          </div>
          <div className="muted small">Net carbs are total carbs minus fiber.</div>
          <button className="btn-block">{saved ? "Saved ✓" : "Save targets"}</button>
        </form>
      )}

      <div className="list" style={{ marginTop: 10 }}>
        <Link className="item" href="/plan"><span className="grow">Work them out from a goal weight</span><span className="muted">›</span></Link>
      </div>

      <h2>Food database</h2>
      <div className="list">
        <Link className="item" href="/foods/new"><span className="grow">Add a new food</span><span className="muted">›</span></Link>
        <Link className="item" href="/recipes/new"><span className="grow">Create a recipe</span><span className="muted">›</span></Link>
        <Link className="item" href="/foods"><span className="grow">View and edit my foods</span><span className="muted">›</span></Link>
      </div>

      <h2>Connect Claude</h2>
      <div className="card stack small">
        <div>In Claude: <b>Settings → Connectors → Add custom connector</b></div>
        <div><label>Server URL</label><input readOnly value={`${origin}/api/mcp`} onFocus={(e) => e.target.select()} /></div>
        <div>
          Add a request header <code>Authorization</code> with the value <code>Bearer YOUR_MCP_SECRET</code>
          {" "}(the MCP_SECRET from your .env file).
        </div>
      </div>

      <h2>Account</h2>
      <button className="btn-ghost btn-block" onClick={async () => { await api("/api/logout", { method: "POST" }); location.href = "/login"; }}>
        Log out
      </button>
    </>
  );
}
