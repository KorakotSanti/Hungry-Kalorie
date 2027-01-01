"use client";
// TODAY: what you've eaten vs. your targets.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api, fmt, localToday, shiftDay } from "@/lib/api";
import { MEALS, type Day, type LogEntry } from "@/lib/types";
import type { DayMark } from "@/lib/days";
import { MacroLine } from "@/components/Nutrition";
import NutrientTable from "@/components/NutrientTable";

function Ring({ value, target }: { value: number; target: number }) {
  const r = 52, c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(value / target, 1) : 0;
  const over = value > target;
  return (
    <div className="ring">
      <svg width="120" height="120" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} stroke="var(--line)" strokeWidth="10" fill="none" />
        <circle cx="60" cy="60" r={r} stroke={over ? "var(--warn)" : "var(--accent)"} strokeWidth="10" fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="center">
        <div className="big">{fmt(Math.abs(target - value))}</div>
        <div className="muted small">{over ? "kcal over" : "kcal left"}</div>
      </div>
    </div>
  );
}

function Bar({ label, v, t, color }: { label: string; v: number; t: number; color: string }) {
  return (
    <div className="macro">
      <div className="row between"><span>{label}</span><span className="muted">{fmt(v)} / {fmt(t)} g</span></div>
      <div className="bar"><div style={{ width: `${Math.min(100, t ? (v / t) * 100 : 0)}%`, background: color }} /></div>
    </div>
  );
}

// Days you couldn't track shouldn't look like days you barely ate.
function DayMarker({ data, isToday, onMark }: { data: Day; isToday: boolean; onMark: (m: DayMark) => void }) {
  if (data.status === "untracked") {
    return (
      <div className="notice good small row between" style={{ marginTop: 10 }}>
        <span>Not tracked. Averages and your plan skip this day.</span>
        <button className="link" onClick={() => onMark(null)}>Undo</button>
      </div>
    );
  }
  if (data.status === "ask" && !isToday) {
    return (
      <div className="notice small" style={{ marginTop: 10 }}>
        <div>This day looks low. Did you log everything?</div>
        <div className="row" style={{ gap: 18 }}>
          <button className="link" onClick={() => onMark("complete")}>Yes, count it</button>
          <button className="link" onClick={() => onMark("untracked")}>No, skip this day</button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 4, textAlign: "right" }}>
      {data.mark === "complete"
        ? <button className="link" onClick={() => onMark(null)}>Marked complete · Undo</button>
        : <button className="link" onClick={() => onMark("untracked")}>Mark as not tracked</button>}
    </div>
  );
}

function label(day: string) {
  const t = localToday();
  if (day === t) return "Today";
  if (day === shiftDay(t, -1)) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function Page() {
  return <Suspense><Today /></Suspense>;
}

function Today() {
  // The day lives in the URL, so the + button knows which day you're looking at.
  const day = useSearchParams().get("date") || localToday();
  const setDay = (d: string) => window.history.replaceState(null, "", d === localToday() ? "/" : `/?date=${d}`);
  const [data, setData] = useState<Day | null>(null);
  const [err, setErr] = useState("");
  const [details, setDetails] = useState(false);

  const load = useCallback(() => {
    let stale = false; // ignore slow answers for a day you've already left
    api<Day>(`/api/day?date=${day}`)
      .then((d) => { if (!stale) { setData(d); setErr(""); } })
      .catch((e) => { if (!stale) setErr(e.message); });
    return () => { stale = true; };
  }, [day]);
  useEffect(load, [load]);

  async function mark(m: DayMark) {
    try { await api("/api/day", { method: "PUT", body: { day, mark: m } }); load(); }
    catch (e: any) { setErr(e.message); }
  }

  async function remove(e: LogEntry) {
    if (!confirm(`Remove ${e.name}?`)) return;
    await api(`/api/log/${e.id}`, { method: "DELETE" });
    load();
  }

  return (
    <>
      <div className="daynav">
        <button aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}>‹</button>
        <h1 style={{ margin: 0 }}>{label(day)}</h1>
        <button aria-label="Next day" onClick={() => setDay(shiftDay(day, 1))}>›</button>
      </div>

      {err && <div className="error">{err}</div>}
      {data && (
        <>
          <div className="card ring-wrap">
            <Ring value={data.totals.calories} target={data.targets.calories} />
            <div className="grow">
              <div className="muted small" style={{ marginBottom: 8 }}>
                {fmt(data.totals.calories)} eaten · {fmt(data.targets.calories)} goal
                {data.estimated_kcal ? <div>{fmt(data.estimated_kcal)} kcal is estimated</div> : null}
              </div>
              <Bar label="Protein" v={data.totals.protein_g} t={data.targets.protein_g} color="var(--protein)" />
              <Bar label="Net carbs" v={data.totals.net_carbs_g} t={data.targets.net_carbs_g} color="var(--carbs)" />
              <Bar label="Fat" v={data.totals.fat_g} t={data.targets.fat_g} color="var(--fat)" />
            </div>
          </div>

          <Link href="/plan" className="card small row between" style={{ marginTop: 10, padding: "10px 14px" }}><span>Calorie plan and weigh-ins</span><span aria-hidden="true">›</span></Link>
          <DayMarker data={data} isToday={day === localToday()} onMark={mark} />

          <div className="card" style={{ marginTop: 10, padding: details ? 14 : "4px 14px" }}>
            <button className="link btn-block" aria-expanded={details} onClick={() => setDetails((v) => !v)}>
              {details ? "Hide full nutrition" : "Full nutrition"}
            </button>
            {details ? (
              <>
                <NutrientTable macros={data.totals} targets={data.targets} nutrients={data.nutrients} items={data.entries.length} />
                <p className="muted small" style={{ marginBottom: 0 }}>
                  % DV is the FDA daily value for adults. “2 of 5 items” means only those foods listed that nutrient, so the real total may be higher.
                  {data.fiber_unknown ? ` Net carbs may be lower than shown: ${data.fiber_unknown} ${data.fiber_unknown === 1 ? "item doesn't" : "items don't"} list fiber.` : ""}
                </p>
              </>
            ) : null}
          </div>

          {MEALS.map((meal) => {
            const items = data.entries.filter((e) => e.meal === meal);
            const kcal = items.reduce((s, e) => s + e.calories, 0);
            return (
              <section key={meal}>
                <h2 className="row between">
                  <span>{meal}{items.length ? ` · ${fmt(kcal)} kcal` : ""}</span>
                  <Link href={`/add?meal=${meal}&date=${day}`} style={{ textTransform: "none", letterSpacing: 0 }}>+ Add</Link>
                </h2>
                {items.length > 0 && (
                  <div className="list">
                    {items.map((e) => (
                      <div className="item" key={e.id}>
                        <div className="grow">
                          <div className="ellipsis">{e.name}</div>
                          {e.estimated ? <><span className="pill">estimate</span>{" "}</> : null}
                          <MacroLine m={e} />
                          {e.amount ? <span className="muted small"> · {e.amount}</span>
                            : e.servings !== 1 ? <span className="muted small"> · ×{fmt(e.servings, 2)}</span> : null}
                        </div>
                        <span className="kcal">{fmt(e.calories)}</span>
                        <button className="icon-btn" aria-label="Remove" onClick={() => remove(e)}>✕</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
