"use client";
// Weight over time: your weigh-ins as dots, where the plan takes you as a line, and the goal.
// Touch or hover to read off a day.
import { useState } from "react";
import { fmt, shiftDay } from "@/lib/api";
import { kgToShown, weightUnit, type BodyUnits } from "@/lib/body-units";

const W = 340, H = 190, L = 34, R = 10, T = 12, B = 24;
const num = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
const short = (day: string, year = false) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });

export default function WeightChart({ weighIns, points, start, goalKg, units }: {
  weighIns: { day: string; kg: number }[]; points: { day: number; kg: number }[]; start: string; goalKg: number; units: BodyUnits;
}) {
  const [at, setAt] = useState<number | null>(null);
  const s = num(start);
  const end = s + Math.max(points.at(-1)?.day ?? 0, 14);
  // Show recent history, but never let years of it squash the plan
  const past = weighIns.filter((w) => num(w.day) >= s - Math.max(60, end - s));
  const first = Math.min(s, ...past.map((w) => num(w.day)));
  const show = (kg: number) => kgToShown(kg, units);
  const ys = [...past.map((w) => show(w.kg)), ...points.map((p) => show(p.kg)), show(goalKg)];
  const lo = Math.floor(Math.min(...ys) / 5) * 5, hi = Math.max(lo + 5, Math.ceil(Math.max(...ys) / 5) * 5);
  const x = (d: number) => L + ((d - first) / (end - first)) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(s + p.day).toFixed(1)} ${y(show(p.kg)).toFixed(1)}`).join("");

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const d = Math.round(first + (((e.clientX - box.left) / box.width) * W - L) / (W - L - R) * (end - first));
    setAt(Math.min(end, Math.max(first, d)));
  }
  const weighed = at === null ? undefined : past.find((w) => num(w.day) === at) ?? past.find((w) => Math.abs(num(w.day) - at) <= (end - first) / 60);
  const planned = at === null || at < s ? undefined : points[Math.min(at - s, points.length - 1)];
  const unit = weightUnit(units);
  const readout = weighed ? `${short(weighed.day, true)}: weighed ${fmt(show(weighed.kg), 1)} ${unit}`
    : planned ? `${short(shiftDay(start, planned.day), true)}: about ${fmt(show(planned.kg), 1)} ${unit}` : "Touch the chart to read a day";
  const mark = weighed ? { x: x(num(weighed.day)), y: y(show(weighed.kg)) } : planned ? { x: x(s + planned.day), y: y(show(planned.kg)) } : null;
  const ticks = [lo, (lo + hi) / 2, hi];

  return (
    <div className="weight-chart">
      <div className="muted small" aria-live="polite">{readout}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Projected weight from ${short(start, true)}, goal ${fmt(show(goalKg), 1)} ${unit}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end">{fmt(t, 1)}</text></g>
        ))}
        <line x1={L} x2={W - R} y1={y(show(goalKg))} y2={y(show(goalKg))} className="goal" />
        {mark ? <line x1={mark.x} x2={mark.x} y1={T} y2={H - B} className="grid" /> : null}
        {points.length > 1 ? <path d={line} className="plan" /> : null}
        {past.map((w) => <circle key={w.day} cx={x(num(w.day))} cy={y(show(w.kg))} r="4" className="dot" />)}
        {mark ? <circle cx={mark.x} cy={mark.y} r="5" className="here" /> : null}
        <text x={L} y={H - 6}>{short(new Date(first * 86_400_000).toISOString().slice(0, 10))}</text>
        <text x={W - R} y={H - 6} textAnchor="end">{short(new Date(end * 86_400_000).toISOString().slice(0, 10), true)}</text>
      </svg>
      <div className="row small muted chart-key">
        <span><i className="k-dot" />Weigh-ins</span>{points.length > 1 ? <span><i className="k-plan" />Plan</span> : null}<span><i className="k-goal" />Goal</span>
      </div>
    </div>
  );
}
