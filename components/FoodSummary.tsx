// What a portion contains, and what it does to the day you're logging to.
import { fmt } from "@/lib/api";
import { HIGHLIGHTS, NUTRIENT_DEFS, sumNutrients, type Nutrients } from "@/lib/nutrients";
import type { Day, Macros, Targets } from "@/lib/types";
import MacroPie from "./MacroPie";
import NutrientTable from "./NutrientTable";
import { carbsOf } from "./Nutrition";
import Section from "./Section";

const digits = (v: number) => (v >= 100 ? 0 : 1);
const width = (v: number, of: number) => `${of > 0 ? Math.min(100, Math.max(0, (v / of) * 100)) : 0}%`;

// Solid = already eaten, lighter = what this adds
function AddBar({ now, add, goal, color }: { now: number; add: number; goal: number; color: string }) {
  return (
    <div className="bar addbar">
      <div style={{ width: width(now + add, goal), background: color, opacity: 0.45 }} />
      <div style={{ width: width(now, goal), background: color }} />
    </div>
  );
}

export default function FoodSummary({ food, day, dayError }: {
  food: Macros & { nutrients: Nutrients }; day: Day | null; dayError?: boolean;
}) {
  const carbs = carbsOf(food);
  const adds: Targets = { calories: food.calories, protein_g: food.protein_g, net_carbs_g: carbs.grams, fat_g: food.fat_g };
  const goals: { key: keyof Targets; label: string; unit: string; color: string }[] = [
    { key: "calories", label: "Calories", unit: "kcal", color: "var(--accent)" },
    { key: "protein_g", label: "Protein", unit: "g", color: "var(--protein)" },
    { key: "net_carbs_g", label: "Net carbs", unit: "g", color: "var(--carbs)" },
    { key: "fat_g", label: "Fat", unit: "g", color: "var(--fat)" },
  ];

  return (
    <>
      <Section id="energy" title="Energy summary">
        <MacroPie calories={food.calories} protein_g={food.protein_g} net_carbs_g={carbs.grams} fat_g={food.fat_g}
          carbsLabel={carbs.known ? "Net carbs" : "Total carbs"} />
        {carbs.known ? null : <p className="muted small" style={{ margin: "4px 0 0" }}>This food doesn't list fiber, so all its carbs are counted.</p>}
      </Section>

      <Section id="targets" title="Macronutrient targets">
        {day ? goals.map(({ key, label, unit, color }) => {
          const now = day.totals[key], goal = day.targets[key], after = now + adds[key];
          const over = Math.round(after - goal);
          return (
            <div className="macro" key={key}>
              <div className="row between">
                <span>{label} <b>+{fmt(adds[key], digits(adds[key]))}</b></span>
                <span className="muted">{fmt(now)} → <span className="after">{fmt(after)}</span> / {fmt(goal)} {unit}</span>
              </div>
              <AddBar now={now} add={adds[key]} goal={goal} color={color} />
              <div className={`small ${over > 0 ? "over" : "muted"}`}>{over > 0 ? `${fmt(over)} ${unit} over your goal` : `${fmt(-over)} ${unit} left after this`}</div>
            </div>
          );
        }) : <div className="muted small">{dayError ? "Couldn't load the day's totals. You can still log this." : "Loading the day's totals…"}</div>}
      </Section>

      <Section id="highlights" title="Highlighted nutrients">
        <div className="highlights">
          {HIGHLIGHTS.map((key) => {
            const def = NUTRIENT_DEFS.find((n) => n.key === key)!;
            const add = food.nutrients[key], had = day?.nutrients[key]?.amount, now = had ?? 0, dv = def.dv!;
            return (
              <div key={key}>
                <div className="row between"><span>{def.label}</span>
                  {add === undefined ? <span className="muted">no data</span> : <b>+{fmt(add, digits(add))} {def.unit}</b>}
                </div>
                <AddBar now={now} add={add ?? 0} goal={dv} color="var(--accent)" />
                <div className="muted small">
                  {had === undefined && add === undefined ? `Daily value ${fmt(dv)} ${def.unit}`
                    : `${day ? "Day " : ""}${fmt(((now + (add ?? 0)) / dv) * 100)}% of ${fmt(dv)} ${def.unit}`}
                </div>
              </div>
            );
          })}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Measured against FDA daily values. Foods that don't list a nutrient aren't counted, so your real total may be higher.</p>
      </Section>

      <Section id="all" title="All nutrients" defaultOpen={false}>
        <NutrientTable macros={food} nutrients={sumNutrients([food.nutrients])} />
      </Section>
    </>
  );
}
