"use client";
// ADD: search your foods, recipes and USDA, scan a barcode, or quick-add calories.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, fmt } from "@/lib/api";
import type { Food, Meal, Recipe } from "@/lib/types";
import AddTabs, { Scanner, type AddMode } from "@/components/AddTabs";
import LogScreen, { foodLoggable, recipeLoggable, type Loggable } from "@/components/LogScreen";
import { MacroLine } from "@/components/Nutrition";
import UsdaSearch from "@/components/UsdaSearch";

export default function Add({ searchParams }: { searchParams: Promise<{ meal?: Meal; date?: string; mode?: string }> }) {
  const { meal, date, mode: startMode } = use(searchParams);
  const [mode, setMode] = useState<AddMode>(startMode === "scan" ? "scan" : "search");
  const router = useRouter();
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [pick, setPick] = useState<Loggable | null>(null);
  const [quick, setQuick] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      api<Food[]>(`/api/foods?q=${encodeURIComponent(q)}`).then(setFoods).catch(() => {});
      api<Recipe[]>(`/api/recipes?q=${encodeURIComponent(q)}`).then(setRecipes).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  async function quickAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    await api("/api/log", { body: { day: date, meal, servings: 1, custom: fd } });
    router.push(date ? `/?date=${date}` : "/");
  }

  const recipeMatches = q ? recipes : recipes.slice(0, 3);

  return (
    <>
      <h1>Add{meal ? ` to ${meal}` : " food"}</h1>
      <AddTabs mode={mode} onChange={setMode} />
      {mode === "scan" ? <Scanner actionLabel="Log it" onPick={(f) => setPick(foodLoggable(f))} /> : (
      <>
      <input autoFocus aria-label="Search" placeholder="Search your foods & recipes" value={q} onChange={(e) => setQ(e.target.value)} />

      {recipeMatches.length > 0 && (
        <>
          <h2>Recipes</h2>
          <div className="list">
            {recipeMatches.map((r) => (
              <button className="item" key={`r${r.id}`} onClick={() =>
                setPick(recipeLoggable(r))}>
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
              setPick(foodLoggable(f))}>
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
        <UsdaSearch key={q} q={q} onPick={(f) => setPick(foodLoggable(f))} />
      )}

      <h2>Other</h2>
      <div className="stack">
        <Link href={`/eating-out?${new URLSearchParams({ ...(meal && { meal }), ...(date && { date }) })}`} className="btn btn-ghost btn-block">Eating out (rough estimate)</Link>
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
        <Link href={`/foods/new?${new URLSearchParams({ from: "add", ...(meal && { meal }), ...(date && { date }) })}`} className="btn btn-ghost btn-block">Create a new food</Link>
      </div>
      </>
      )}

      {pick && <LogScreen item={pick} day={date} defaultMeal={meal} onClose={() => setPick(null)} />}
    </>
  );
}
