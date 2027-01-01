"use client";
// PLAN: your details and goal → a daily calorie goal and the date you'd get there.
import { useCallback, useEffect, useState } from "react";
import { api, fmt, localToday, shiftDay } from "@/lib/api";
import { cmToFeet, convertWeight, feetToCm, kgToShown, shownToKg, weightUnit, type BodyUnits } from "@/lib/body-units";
import { deficitForDays, learnedMaintenance, maintenance, minHealthyKg, planWarnings, project, suggestMacros, type Activity, type Profile, type SavedPlan } from "@/lib/plan";
import type { Targets } from "@/lib/types";
import { parseAmount } from "@/lib/units";
import Section from "@/components/Section";
import WeightChart from "@/components/WeightChart";

type Info = {
  plan: SavedPlan | null; weighIns: { day: string; kg: number }[]; learned: ReturnType<typeof learnedMaintenance>;
  last7: { average: number | null; counted: number; estimated_kcal: number }; targets: Targets;
};
type Form = {
  units: BodyUnits; sex: "" | Profile["sex"]; age: string; feet: string; inches: string; cm: string; activity: Activity;
  goal: string; by: "deficit" | "date"; deficit: string; date: string; adjust: number;
};

const LEVELS: [Activity, string][] = [
  ["sedentary", "Mostly sitting (desk job)"], ["light", "Light exercise, 1–2 days a week"], ["moderate", "Moderate exercise, 3–5 days a week"],
  ["very", "Hard exercise, 6–7 days a week"], ["athlete", "Training twice a day"],
];
const longDate = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

function fromPlan(p: SavedPlan | null): Form {
  const units = p?.units ?? "us";
  const ft = p ? cmToFeet(p.profile.height_cm) : null;
  return {
    units, sex: p?.profile.sex ?? "", age: p ? String(p.profile.age) : "",
    feet: ft ? String(ft.feet) : "", inches: ft ? String(ft.inches) : "", cm: p ? String(p.profile.height_cm) : "",
    activity: p?.profile.activity ?? "sedentary", goal: p ? String(kgToShown(p.goal_kg, units)) : "",
    by: "deficit", deficit: String(p?.deficit ?? 500), date: "", adjust: p?.adjust ?? 0,
  };
}

export default function PlanPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [weight, setWeight] = useState("");
  const [weighDay, setWeighDay] = useState(localToday());
  const [macros, setMacros] = useState<Record<"protein_g" | "net_carbs_g" | "fat_g", string> | null>(null); // null = use the suggestion
  const [allWeighIns, setAllWeighIns] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const i = await api<Info>("/api/plan");
    setInfo(i);
    setF((cur) => cur ?? fromPlan(i.plan)); // keep what's being typed
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);

  if (!info || !f) return <><h1>Plan</h1>{err ? <div className="error">{err}</div> : <div className="muted">Loading…</div>}</>;

  const today = localToday();
  const u = f.units, unit = weightUnit(u);
  const change = (patch: Partial<Form>) => { setF({ ...f, ...patch }); setMacros(null); setNote(""); };
  const show = (kg: number) => `${fmt(kgToShown(kg, u), 1)} ${unit}`;

  function switchUnits(to: BodyUnits) {
    if (to === u || !f) return;
    const goal = parseAmount(f.goal), typed = parseAmount(weight), ft = f.cm ? cmToFeet(parseAmount(f.cm)) : null;
    const cm = f.feet ? String(feetToCm(parseAmount(f.feet), parseAmount(f.inches))) : "";
    change({
      units: to, goal: goal ? String(convertWeight(goal, u, to)) : "",
      ...(to === "metric" ? { cm } : ft ? { feet: String(ft.feet), inches: String(ft.inches) } : { feet: "", inches: "" }),
    });
    if (typed) setWeight(String(convertWeight(typed, u, to)));
  }

  // ---- Work the plan out from what's on screen ----
  const height_cm = u === "us" ? (parseAmount(f.feet) ? feetToCm(parseAmount(f.feet), parseAmount(f.inches)) : 0) : parseAmount(f.cm);
  const age = parseAmount(f.age);
  const now = info.weighIns.at(-1);
  const goalKg = parseAmount(f.goal) ? shownToKg(parseAmount(f.goal), u) : 0;
  const profile: Profile | null = f.sex && age >= 18 && age <= 120 && height_cm >= 100 && height_cm <= 250
    ? { sex: f.sex, age, height_cm, activity: f.activity } : null;
  const maintain = profile && now ? maintenance(profile, now.kg, f.adjust) : null;
  const days = f.date ? daysBetween(today, f.date) : 0;
  const floorKg = height_cm ? minHealthyKg(height_cm) : 0;

  let problem = !f.sex ? "Choose male or female. The formula needs it."
    : !f.age ? "Enter your age." : age < 18 ? "The formula is for adults, 18 and over." : !height_cm ? "Enter your height."
    : !profile ? "Check your age and height." : !now ? "Add a weigh-in below to get started."
    : !goalKg ? "Enter a goal weight." : goalKg >= now.kg ? `Your goal needs to be below your current weight, ${show(now.kg)}.`
    : goalKg < floorKg ? `That's below a healthy weight for your height. The lowest this plan goes is ${show(Math.ceil(floorKg * 10) / 10)}.`
    : f.by === "date" && days <= 0 ? "Choose a date after today." : "";

  let deficit = parseAmount(f.deficit);
  if (!problem && f.by === "date") {
    const d = deficitForDays(profile!, now!.kg, goalKg, days, f.adjust);
    if (d === null) problem = "That date is too soon to reach safely or at all. Try a later one.";
    else deficit = d;
  } else if (!problem && !deficit) problem = "Enter a deficit, like 500.";
  const calories = maintain ? Math.round((maintain - deficit) / 10) * 10 : 0;
  if (!problem && calories < 800) problem = "That leaves too little to eat. Choose a smaller deficit or a later date.";

  const result = problem ? null : project(profile!, now!.kg, goalKg, calories, f.adjust);
  const warnings = problem ? [] : planWarnings(profile!, now!.kg, calories, f.adjust);
  const suggested = suggestMacros(calories, info.targets);
  const chosen = macros ?? { protein_g: String(suggested.protein_g), net_carbs_g: String(suggested.net_carbs_g), fat_g: String(suggested.fat_g) };
  const macroKcal = parseAmount(chosen.protein_g) * 4 + parseAmount(chosen.net_carbs_g) * 4 + parseAmount(chosen.fat_g) * 9;
  const showLearned = info.learned !== null && maintain !== null && Math.abs(info.learned - maintain) >= 50;

  async function act(fn: () => Promise<unknown>, done = "") {
    setBusy(true); setErr(""); setNote("");
    try { await fn(); await load(); setNote(done); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  const savePlan = () => api("/api/plan", { method: "PUT", body: { profile, goal_kg: goalKg, deficit: Math.round(deficit), adjust: f.adjust, units: u } satisfies { [k in keyof SavedPlan]: unknown } });
  const applyTargets = () => act(async () => {
    await savePlan();
    await api("/api/targets", { method: "PUT", body: { calories, protein_g: parseAmount(chosen.protein_g), net_carbs_g: parseAmount(chosen.net_carbs_g), fat_g: parseAmount(chosen.fat_g) } });
  }, "These are now your daily targets.");
  const addWeighIn = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseAmount(weight);
    if (!n) { setErr("Enter your weight."); return; }
    act(async () => { await api("/api/weigh-ins", { body: { day: weighDay, kg: shownToKg(n, u) } }); setWeight(""); setWeighDay(today); setMacros(null); });
  };
  const listed = [...info.weighIns].reverse();

  return (
    <>
      <div className="row between"><h1>Plan</h1>
        <div className="seg units" role="group" aria-label="Units">
          <button type="button" aria-pressed={u === "us"} onClick={() => switchUnits("us")}>lb</button>
          <button type="button" aria-pressed={u === "metric"} onClick={() => switchUnits("metric")}>kg</button>
        </div>
      </div>

      <div className="stack">
        {result ? (
          <div className="card stack">
            <div className="muted small">Eat about</div>
            <div className="plan-goal"><b>{fmt(calories)}</b> kcal a day</div>
            {result.days !== null
              ? <div>to reach {show(goalKg)} around <b>{longDate(shiftDay(today, result.days))}</b> <span className="muted">({fmt(result.days / 7)} weeks)</span></div>
              : <div className="over">{result.levelsOffKg !== undefined && result.levelsOffKg > goalKg ? `At this intake you'd level off around ${show(result.levelsOffKg)}, before your goal. Try a larger deficit.` : "This would take more than 5 years. Try a larger deficit."}</div>}
            <div className="muted small">
              You burn about {fmt(maintain)} kcal a day now{f.adjust ? ", based on your own results" : ", from a standard formula"}. Your deficit is about {fmt(deficit)} kcal. The estimate assumes you eat this much every day.
            </div>
            {f.adjust ? <button type="button" className="link" onClick={() => change({ adjust: 0 })}>Go back to the formula</button> : null}
            {warnings.map((w) => <div className="notice small" key={w}>{w}</div>)}
            <WeightChart weighIns={info.weighIns} points={result.points} start={today} goalKg={goalKg} units={u} />
          </div>
        ) : <div className="notice good small">{problem}</div>}

        {showLearned && profile && now ? (
          <div className="card stack">
            <b>Your results say {fmt(info.learned)} kcal</b>
            <div className="small">Going by your last 28 days of logs and weigh-ins, that's what keeps your weight steady. The plan is using {fmt(maintain)}.</div>
            <button type="button" className="btn-ghost btn-block" onClick={() => change({ adjust: Math.round(info.learned! - maintenance(profile, now.kg)) })}>Use {fmt(info.learned)} in my plan</button>
          </div>
        ) : null}

        <Section id="plan-goal" title="Goal">
          <div className="stack">
            <div><label htmlFor="p-goal">Goal weight ({unit})</label><input id="p-goal" inputMode="decimal" value={f.goal} onChange={(e) => change({ goal: e.target.value })} /></div>
            <div className="seg" role="group" aria-label="Plan by">
              <button type="button" aria-pressed={f.by === "deficit"} onClick={() => change({ by: "deficit", ...(problem ? {} : { deficit: String(Math.round(deficit)) }) })}>Set a deficit</button>
              <button type="button" aria-pressed={f.by === "date"} onClick={() => change({ by: "date", date: f.date || (result?.days ? shiftDay(today, result.days) : "") })}>Set a date</button>
            </div>
            {f.by === "deficit"
              ? <div><label htmlFor="p-deficit">Eat this much less than you burn (kcal a day)</label><input id="p-deficit" inputMode="numeric" value={f.deficit} onChange={(e) => change({ deficit: e.target.value })} /></div>
              : <div><label htmlFor="p-date">Reach it by</label><input id="p-date" type="date" min={shiftDay(today, 1)} value={f.date} onChange={(e) => change({ date: e.target.value })} /></div>}
          </div>
        </Section>

        <Section id="plan-weigh" title="Weigh-ins">
          <form className="stack" onSubmit={addWeighIn}>
            <div className="grid2">
              <div><label htmlFor="p-weight">Weight ({unit})</label><input id="p-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
              <div><label htmlFor="p-day">Date</label><input id="p-day" type="date" max={today} value={weighDay} onChange={(e) => setWeighDay(e.target.value)} /></div>
            </div>
            <button className="btn-ghost btn-block" disabled={busy}>{info.weighIns.some((w) => w.day === weighDay) ? "Replace this day's weigh-in" : "Add weigh-in"}</button>
          </form>
          {listed.length ? (
            <div className="weighs">
              {(allWeighIns ? listed : listed.slice(0, 5)).map((w) => (
                <div className="row" key={w.day}>
                  <span className="grow">{longDate(w.day)}</span><b>{show(w.kg)}</b>
                  <button type="button" className="link" aria-label={`Edit ${longDate(w.day)}`} onClick={() => { setWeighDay(w.day); setWeight(String(kgToShown(w.kg, u))); document.getElementById("p-weight")?.focus(); }}>Edit</button>
                  <button type="button" className="icon-btn" aria-label={`Delete ${longDate(w.day)}`}
                    onClick={() => { if (confirm(`Delete the weigh-in from ${longDate(w.day)}?`)) act(() => api(`/api/weigh-ins/${w.day}`, { method: "DELETE" })); }}>✕</button>
                </div>
              ))}
              {listed.length > 5 ? <button type="button" className="link" onClick={() => setAllWeighIns((v) => !v)}>{allWeighIns ? "Show fewer" : `Show all ${listed.length}`}</button> : null}
            </div>
          ) : null}
        </Section>

        <Section id="plan-you" title="About you">
          <div className="stack">
            <div className="grid2">
              <div><label htmlFor="p-sex">Sex (for the formula)</label>
                <select id="p-sex" value={f.sex} onChange={(e) => change({ sex: e.target.value as Form["sex"] })}><option value="">Choose…</option><option value="male">Male</option><option value="female">Female</option></select></div>
              <div><label htmlFor="p-age">Age</label><input id="p-age" inputMode="numeric" value={f.age} onChange={(e) => change({ age: e.target.value })} /></div>
            </div>
            {u === "us" ? (
              <div className="grid2">
                <div><label htmlFor="p-ft">Height, feet</label><input id="p-ft" inputMode="numeric" value={f.feet} onChange={(e) => change({ feet: e.target.value })} /></div>
                <div><label htmlFor="p-in">Inches</label><input id="p-in" inputMode="decimal" value={f.inches} onChange={(e) => change({ inches: e.target.value })} /></div>
              </div>
            ) : <div><label htmlFor="p-cm">Height (cm)</label><input id="p-cm" inputMode="decimal" value={f.cm} onChange={(e) => change({ cm: e.target.value })} /></div>}
            <div><label htmlFor="p-act">How active are you?</label>
              {/* A learned number already includes how active you were, so a new level starts from the formula again */}
              <select id="p-act" value={f.activity} onChange={(e) => change({ activity: e.target.value as Activity, adjust: 0 })}>{LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          </div>
        </Section>

        {result ? (
          <Section id="plan-macros" title="Daily targets">
            <div className="stack">
              <div className="grid3">
                {([["protein_g", "Protein g"], ["net_carbs_g", "Net carbs g"], ["fat_g", "Fat g"]] as const).map(([k, l]) => (
                  <div key={k}><label htmlFor={`p-${k}`}>{l}</label><input id={`p-${k}`} inputMode="numeric" value={chosen[k]} onChange={(e) => { setMacros({ ...chosen, [k]: e.target.value }); setNote(""); }} /></div>
                ))}
              </div>
              <div className="muted small">
                Protein stays as it is now, and carbs and fat share the rest. These add up to {fmt(macroKcal)} of {fmt(calories)} kcal.
                {" "}Your targets today: {fmt(info.targets.calories)} kcal.
              </div>
              <button type="button" className="btn-block" disabled={busy} onClick={applyTargets}>Use these targets</button>
              <button type="button" className="btn-block btn-ghost" disabled={busy} onClick={() => act(savePlan, "Plan saved. Your daily targets haven't changed.")}>Save the plan only</button>
            </div>
          </Section>
        ) : null}
        {err ? <div className="error">{err}</div> : null}
        {note ? <div className="notice good small" role="status">{note}</div> : null}

        <Section id="plan-week" title="Last 7 days">
          {info.last7.average === null ? <div className="muted small">No full days logged yet.</div> : (
            <div><b>{fmt(info.last7.average)} kcal a day</b> on average
              <div className="muted small">{info.last7.counted} of 7 days counted{info.last7.estimated_kcal ? ` · ${fmt(info.last7.estimated_kcal)} kcal of it estimated` : ""}. Blank days, days marked not tracked and days that look incomplete are left out.</div>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
