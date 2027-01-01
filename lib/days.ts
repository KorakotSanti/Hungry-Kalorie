// Which days say something true about how much you eat. Averages and the calorie plan only use "counted" days.
export type DayMark = "untracked" | "complete" | null;
export type DayStatus = "counted" | "untracked" | "blank" | "ask";

export function dayStatus(d: { mark: DayMark; kcal: number; entries: number; target: number }): DayStatus {
  if (d.mark === "untracked") return "untracked";
  if (d.mark === "complete") return "counted";
  if (d.entries === 0) return "blank"; // no entries means not logged, never "ate nothing"
  return d.kcal < d.target / 2 ? "ask" : "counted";
}
