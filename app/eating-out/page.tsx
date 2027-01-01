"use client";
// EATING OUT: build a rough meal from dishes, their parts, or menu calories. Everything is saved as an estimate.
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt, localToday, mealForNow } from "@/lib/api";
import { netCarbs } from "@/lib/macros";
import { allNutrients } from "@/lib/nutrients";
import { SIZES, type Size } from "@/lib/portions";
import { MEALS, type Food, type FoodInput, type Meal, type Recipe } from "@/lib/types";
import { parseAmount, servingSizes, toServings, type Unit } from "@/lib/units";
import { recipeLoggable, type Loggable } from "@/components/LogScreen";
import UnitSelect from "@/components/UnitSelect";
import UsdaSearch from "@/components/UsdaSearch";

type Item = {
  key: number; name: string; serving: string;
  food: { calories: number; protein_g: number; carbs_g: number; fat_g: number };
  fiber?: number;
  send: object; // what identifies it to the server
  size: Size | "exact" | "menu";
  qty: string; unit: Unit;
  grams?: number; // recipes: weight of one serving
};

const sizesOf = (i: Item) => (i.grams ? { g: i.grams } : servingSizes(i.serving));
const servingsOf = (i: Item) => (i.size === "menu" ? 1 : i.size === "exact" ? toServings(parseAmount(i.qty), i.unit, sizesOf(i)) : SIZES[i.size]);

function amountOf(i: Item): string | undefined {
  if (i.size === "menu") return undefined;
  if (i.size === "exact") return i.unit === "serving" ? `${parseAmount(i.qty)} × ${i.serving}` : `${parseAmount(i.qty)} ${i.unit}`;
  const g = sizesOf(i).g;
  return g ? `${i.size} (${fmt(g * SIZES[i.size])} g)` : i.size;
}

export default function EatingOut({ searchParams }: { searchParams: Promise<{ meal?: Meal; date?: string }> }) {
  const { meal: startMeal, date } = use(searchParams);
  const router = useRouter();
  const [meal, setMeal] = useState<Meal>(startMeal ?? mealForNow());
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const term = q.trim();

  useEffect(() => {
    if (!term) { setFoods([]); setRecipes([]); return; }
    let stale = false;
    const t = setTimeout(() => {
      api<Food[]>(`/api/foods?q=${encodeURIComponent(term)}`).then((f) => { if (!stale) setFoods(f.slice(0, 6)); }).catch(() => {});
      api<Recipe[]>(`/api/recipes?q=${encodeURIComponent(term)}`).then((r) => { if (!stale) setRecipes(r.slice(0, 4)); }).catch(() => {});
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [term]);

  function add(i: Omit<Item, "key" | "size" | "qty" | "unit"> & { size?: Item["size"] }) {
    setItems((all) => [...all, { size: "regular", qty: "", unit: "g", ...i, key: Math.max(0, ...all.map((x) => x.key)) + 1 }]);
    setQ(""); setMenu(false); setErr("");
  }
  const addFood = (f: Food | FoodInput) => add({
    name: f.brand ? `${f.name} (${f.brand})` : f.name, serving: f.serving_desc, food: f, fiber: allNutrients(f).fiber_g,
    send: "id" in f ? { food_id: f.id } : { food: f },
  });
  function addRecipe(r: Recipe) {
    const l = recipeLoggable(r) as Extract<Loggable, { kind: "recipe" }>;
    add({ name: r.name, serving: l.serving_desc, food: r, fiber: allNutrients(r).fiber_g, send: { recipe_id: r.id }, grams: l.grams ?? undefined });
  }
  function addMenu(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const n = (k: string) => parseAmount(String(fd.get(k) ?? ""));
    if (!n("calories")) { setErr("Enter the calories from the menu."); return; }
    const food = { calories: n("calories"), protein_g: n("protein_g"), carbs_g: n("carbs_g"), fat_g: n("fat_g") };
    const name = String(fd.get("name")).trim() || "Restaurant meal";
    add({ name, serving: "from the menu", food, send: { custom: { name, ...food } }, size: "menu" });
  }
  const change = (key: number, patch: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const total = items.reduce((t, i) => {
    const s = servingsOf(i);
    return {
      kcal: t.kcal + i.food.calories * s, p: t.p + i.food.protein_g * s,
      c: t.c + netCarbs(i.food.carbs_g, i.fiber) * s, f: t.f + i.food.fat_g * s,
    };
  }, { kcal: 0, p: 0, c: 0, f: 0 });
  const unfinished = items.find((i) => servingsOf(i) <= 0);

  async function save() {
    setBusy(true); setErr("");
    try {
      await api("/api/log/meal", { body: {
        day: date ?? localToday(), meal,
        items: items.map((i) => ({ ...i.send, servings: servingsOf(i), amount: amountOf(i) })),
      } });
      router.push(date ? `/?date=${date}` : "/");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <>
      <h1>Eating out</h1>
      <p className="muted small" style={{ marginTop: -8 }}>Add the whole dish, its main parts, or both. A rough guess is fine: it's saved as an estimate.</p>

      <label htmlFor="out-meal">Meal</label>
      <select id="out-meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
        {MEALS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
      </select>

      {items.length > 0 ? (
        <>
          <h2>Your meal</h2>
          <div className="list">
            {items.map((i) => (
              <div className="item ing" key={i.key}>
                <div className="row">
                  <div className="grow">
                    {i.name}
                    <div className="muted small">{i.size === "menu" ? i.serving : amountOf(i)}</div>
                  </div>
                  <span className="kcal">{servingsOf(i) > 0 ? fmt(i.food.calories * servingsOf(i)) : "–"}</span>
                  <button type="button" className="icon-btn" aria-label={`Remove ${i.name}`} onClick={() => setItems((all) => all.filter((x) => x.key !== i.key))}>✕</button>
                </div>
                {i.size === "menu" ? null : (
                  <div className="seg four" role="group" aria-label={`Portion of ${i.name}`} style={{ marginTop: 8 }}>
                    {(["small", "regular", "large", "exact"] as const).map((s) => (
                      <button type="button" key={s} aria-pressed={i.size === s}
                        onClick={() => change(i.key, { size: s, ...(s === "exact" && !i.qty ? { unit: sizesOf(i).g ? "g" : "serving" } : {}) })}>
                        {s[0].toUpperCase() + s.slice(1)}
                      </button>
                    ))}
                  </div>
                )}
                {i.size === "exact" ? (
                  <div className="grid2">
                    <input inputMode="decimal" aria-label={`Amount of ${i.name}`} placeholder="Amount" value={i.qty} onChange={(e) => change(i.key, { qty: e.target.value })} />
                    <UnitSelect aria-label={`Unit for ${i.name}`} value={i.unit} sizes={sizesOf(i)} weight={!!sizesOf(i).g} serving={`× ${i.serving}`} onChange={(unit) => change(i.key, { unit })} />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : null}

      <h2>{items.length ? "Add more" : "What did you have?"}</h2>
      <input aria-label="Search a dish or a part" placeholder="Pad thai, rice, grilled chicken…" value={q} onChange={(e) => setQ(e.target.value)} />
      {term.length > 1 ? <UsdaSearch key={term} q={term} dishes onPick={addFood} /> : null}
      {recipes.length + foods.length > 0 ? (
        <>
          <h2>Your foods and recipes</h2>
          <div className="list">
            {recipes.map((r) => (
              <button type="button" className="item" key={`r${r.id}`} onClick={() => addRecipe(r)}>
                <div className="grow"><div className="ellipsis">{r.name}</div><span className="muted small">recipe, 1 serving</span></div>
                <span className="kcal">{fmt(r.calories)}</span>
              </button>
            ))}
            {foods.map((f) => (
              <button type="button" className="item" key={f.id} onClick={() => addFood(f)}>
                <div className="grow"><div className="ellipsis">{f.name}</div><span className="muted small">{f.brand ? `${f.brand} · ` : ""}{f.serving_desc}</span></div>
                <span className="kcal">{fmt(f.calories)}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      <div style={{ marginTop: 10 }}>
        {menu ? (
          <form className="card stack" onSubmit={addMenu}>
            <div><label htmlFor="menu-name">What was it?</label><input id="menu-name" name="name" placeholder="Restaurant meal" /></div>
            <div className="grid2">
              <div><label htmlFor="menu-kcal">Calories</label><input id="menu-kcal" name="calories" inputMode="decimal" /></div>
              <div><label htmlFor="menu-p">Protein g (optional)</label><input id="menu-p" name="protein_g" inputMode="decimal" /></div>
              <div><label htmlFor="menu-c">Carbs g (optional)</label><input id="menu-c" name="carbs_g" inputMode="decimal" /></div>
              <div><label htmlFor="menu-f">Fat g (optional)</label><input id="menu-f" name="fat_g" inputMode="decimal" /></div>
            </div>
            <button className="btn-block btn-ghost">Add to this meal</button>
          </form>
        ) : <button type="button" className="btn-ghost btn-block" onClick={() => setMenu(true)}>Type in calories from a menu</button>}
      </div>

      {err ? <div className="error" style={{ marginTop: 10 }}>{err}</div> : null}
      {items.length > 0 ? (
        <div className="card stack total-bar">
          <div>
            <div className="row between"><b>About {fmt(total.kcal)} kcal</b><span className="pill">estimate</span></div>
            <span className="muted small">P {fmt(total.p)} · Net C {fmt(total.c)} · F {fmt(total.f)}</span>
          </div>
          <button type="button" className="btn-block" disabled={busy || !!unfinished} onClick={save}>
            {busy ? "Adding…" : unfinished ? `Enter an amount for ${unfinished.name}` : "Add to log"}
          </button>
        </div>
      ) : null}
    </>
  );
}
