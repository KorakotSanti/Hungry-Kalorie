import { fmt } from "@/lib/api";
import { netCarbs } from "@/lib/macros";
import { NUTRIENT_DEFS, NUTRIENT_GROUPS, type NutrientTotals } from "@/lib/nutrients";
import type { Macros, Targets } from "@/lib/types";

const digits = (v: number) => (v >= 100 ? 0 : v >= 1 ? 1 : 2);

function Row({ label, amount, unit, pct, note }: { label: string; amount: number | null; unit: string; pct?: number | null; note?: string }) {
  return (
    <tr>
      <td>
        {label}{note ? <span className="muted small"> · {note}</span> : null}
        {pct == null ? null : <div className="bar thin"><div style={{ width: `${Math.min(100, pct)}%`, background: "var(--accent)" }} /></div>}
      </td>
      <td>{amount === null ? <span className="muted">no data</span> : `${fmt(amount, digits(amount))} ${unit}`}</td>
      <td className="muted">{amount === null || pct == null ? "" : `${fmt(pct)}%`}</td>
    </tr>
  );
}

// Full nutrition breakdown. With `items` (number of log entries), it flags totals that are
// incomplete because some entries didn't list that nutrient.
export default function NutrientTable({ macros, targets, nutrients, items }: {
  macros: Macros & { net_carbs_g?: number }; targets?: Targets; nutrients: NutrientTotals; items?: number;
}) {
  const net = macros.net_carbs_g ?? (nutrients.fiber_g || !macros.carbs_g ? netCarbs(macros.carbs_g, nutrients.fiber_g?.amount) : null);
  const goal = (k: keyof Targets, v: number | null) => (targets && targets[k] > 0 && v !== null ? (v / targets[k]) * 100 : null);
  return (
    <table className="nutrients">
      <thead><tr><th>Energy & macros</th><th /><th>{targets ? "Goal" : ""}</th></tr></thead>
      <tbody>
        <Row label="Calories" amount={macros.calories} unit="kcal" pct={goal("calories", macros.calories)} />
        <Row label="Protein" amount={macros.protein_g} unit="g" pct={goal("protein_g", macros.protein_g)} />
        <Row label="Net carbs" amount={net} unit="g" pct={goal("net_carbs_g", net)} />
        <Row label="Total carbs" amount={macros.carbs_g} unit="g" />
        <Row label="Fat" amount={macros.fat_g} unit="g" pct={goal("fat_g", macros.fat_g)} />
      </tbody>
      {NUTRIENT_GROUPS.map((group) => (
        <tbody key={group}>
          <tr><th>{group}</th><th /><th>% DV</th></tr>
          {NUTRIENT_DEFS.filter((n) => n.group === group).map((n) => {
            const t = nutrients[n.key];
            return (
              <Row key={n.key} label={n.label} unit={n.unit}
                amount={t ? t.amount : null}
                pct={t && n.dv ? (t.amount / n.dv) * 100 : null}
                note={t && items && t.items < items ? `${t.items} of ${items} items` : undefined} />
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
