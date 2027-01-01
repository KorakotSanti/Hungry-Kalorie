import { fmt } from "@/lib/api";
import { macroShares } from "@/lib/macros";

const R = 50;
const at = (turn: number) => `${(60 + R * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${(60 - R * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;

// Where the energy comes from: share of calories from protein, net carbs and fat.
export default function MacroPie({ calories, protein_g, net_carbs_g, fat_g, carbsLabel = "Net carbs" }: {
  calories: number; protein_g: number; net_carbs_g: number; fat_g: number; carbsLabel?: string;
}) {
  const shares = macroShares({ protein_g, net_carbs_g, fat_g });
  const rows = [
    { label: "Protein", grams: protein_g, pct: shares?.protein ?? 0, color: "var(--protein)" },
    { label: carbsLabel, grams: net_carbs_g, pct: shares?.net_carbs ?? 0, color: "var(--carbs)" },
    { label: "Fat", grams: fat_g, pct: shares?.fat ?? 0, color: "var(--fat)" },
  ];
  let from = 0;
  return (
    <>
      <div className="energy">
        <svg viewBox="0 0 120 120" role="img" aria-label={shares ? rows.map((r) => `${r.label} ${fmt(r.pct)}%`).join(", ") : "No macros"}>
          {!shares ? <circle cx="60" cy="60" r={R} fill="var(--line)" /> : rows.map((r) => {
            const start = from / 100;
            from += r.pct;
            if (r.pct <= 0) return null;
            // A full circle can't be drawn as one arc
            if (r.pct > 99.9) return <circle key={r.label} cx="60" cy="60" r={R} fill={r.color} />;
            return (
              <path key={r.label} fill={r.color} stroke="var(--card)" strokeWidth="2" strokeLinejoin="round"
                d={`M60 60 L${at(start)} A${R} ${R} 0 ${r.pct > 50 ? 1 : 0} 1 ${at(from / 100)} Z`}>
                <title>{`${r.label}: ${fmt(r.pct)}% of calories`}</title>
              </path>
            );
          })}
        </svg>
        <div className="grow">
          <div className="energy-kcal"><b>{fmt(calories)}</b> kcal</div>
          <table className="energy-rows"><tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td><i style={{ background: r.color }} />{r.label}</td>
                <td>{fmt(r.grams, 1)} g</td>
                <td className="muted">{fmt(r.pct)}%</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>Percentages are shares of calories.</p>
    </>
  );
}
