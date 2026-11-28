"use client";
// ADD: search your foods + recipes, USDA whole foods, or quick-add calories.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, fmt } from "@/lib/api";
import type { Food, FoodInput, Meal, Recipe } from "@/lib/types";
import LogSheet, { type Loggable } from "@/components/LogSheet";
import { MacroLine } from "@/components/Nutrition";

export default function Add({ searchParams }: { searchParams: Promise<{ meal?: Meal; date?: string }> }) {
  const { meal, date } = use(searchParams);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [usda, setUsda] = useState<FoodInput[] | null>(null);
  const [usdaBusy, setUsdaBusy] = useState(false);
  const [pick, setPick] = useState<Loggable | null>(null);
  const [quick, setQuick] = useState(false);

  useEffect(() => {
    setUsda(null);
    const t = setTimeout(() => {
      api<Food[]>(`/api/foods?q=${encodeURIComponent(q)}`).then(setFoods).catch(() => {});
      api<Recipe[]>(`/api/recipes?q=${encodeURIComponent(q)}`).then(setRecipes).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  async function searchUsda() {
    setUsdaBusy(true);
    try { setUsda(await api<FoodInput[]>(`/api/usda?q=${encodeURIComponent(q)}`)); }
    catch { setUsda([]); }
    setUsdaBusy(false);
  }

  async function quickAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    await api("/api/log", { body: { day: date, meal, servings: 1, custom: fd } });
    router.push(date ? `/?date=${date}` : "/");
  }

  const recipeMatches = q ? recipes : recipes.slice(0, 3);

  return (
    <>
      <div className="row between">
        <h1>Add{meal ? ` to ${meal}` : ""}</h1>
        <Link href="/scan" className="btn btn-ghost" style={{ padding: "8px 12px" }}>Scan</Link>
      </div>
      <input autoFocus placeholder="Search your foods & recipes" value={q} onChange={(e) => setQ(e.target.value)} />

      {recipeMatches.length > 0 && (
        <>
          <h2>Recipes</h2>
          <div className="list">
            {recipeMatches.map((r) => (
              <button className="item" key={`r${r.id}`} onClick={() =>
                setPick({ kind: "recipe", id: r.id, name: r.name, serving_desc: "1 serving", macros: r })}>
                <div className="grow"><div className="ellipsis">{r.name}</div><MacroLine m={r} /></div>
                <span className="kcal">{fmt(r.calories)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h2>{q ? "My foods" : "Recent foods"}</h2>
      {foods.length === 0 ? (
        <div className="muted small">{q ? "Nothing in your library matches." : "Your library is empty. Scan something!"}</div>
      ) : (
        <div className="list">
          {foods.map((f) => (
            <button className="item" key={f.id} onClick={() =>
              setPick({ kind: "food", id: f.id, name: f.name, brand: f.brand, serving_desc: f.serving_desc, macros: f })}>
              <div className="grow">
                <div className="ellipsis">{f.name}</div>
                <span className="muted small">{f.brand ? `${f.brand} · ` : ""}{f.serving_desc}</span>
              </div>
              <span className="kcal">{fmt(f.calories)}</span>
            </button>
          ))}
        </div>
      )}

      {q.trim().length > 1 && (
        <>
          <h2>USDA whole foods</h2>
          {usda === null ? (
            <button className="btn-ghost btn-block" onClick={searchUsda} disabled={usdaBusy}>
              {usdaBusy ? "Searching…" : `Search USDA for “${q}”`}
            </button>
          ) : usda.length === 0 ? (
            <div className="muted small">No USDA matches.</div>
          ) : (
            <div className="list">
              {usda.map((f, i) => (
                <button className="item" key={i} onClick={() =>
                  setPick({ kind: "new-food", food: f, name: f.name, serving_desc: f.serving_desc, macros: f })}>
                  <div className="grow"><div className="ellipsis">{f.name}</div><span className="muted small">per 100 g</span></div>
                  <span className="kcal">{fmt(f.calories)}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <h2>Other</h2>
      <div className="stack">
        {!quick ? (
          <button className="btn-ghost btn-block" onClick={() => setQuick(true)}>Quick add calories</button>
        ) : (
          <form className="card stack" onSubmit={quickAdd}>
            <div><label>What was it?</label><input name="name" required placeholder="Coffee shop muffin" /></div>
            <div className="grid2">
              <div><label>Calories</label><input name="calories" inputMode="decimal" required /></div>
              <div><label>Protein g</label><input name="protein_g" inputMode="decimal" /></div>
              <div><label>Carbs g</label><input name="carbs_g" inputMode="decimal" /></div>
              <div><label>Fat g</label><input name="fat_g" inputMode="decimal" /></div>
            </div>
            <button className="btn-block">Add to log</button>
          </form>
        )}
        <Link href="/foods/new" className="btn btn-ghost btn-block">Create a new food</Link>
      </div>

      {pick && <LogSheet item={pick} day={date} defaultMeal={meal} onClose={() => setPick(null)} />}
    </>
  );
}
