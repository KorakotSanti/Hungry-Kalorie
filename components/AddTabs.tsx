"use client";
// The Search / Scan switch, shared by the Add page and the recipe ingredient picker.
import dynamic from "next/dynamic";

// Only downloaded when someone actually scans
export const Scanner = dynamic(() => import("./Scanner"), { ssr: false, loading: () => <div className="card muted">Starting camera…</div> });

export type AddMode = "search" | "scan";

export default function AddTabs({ mode, onChange }: { mode: AddMode; onChange: (m: AddMode) => void }) {
  return (
    <div className="seg card-seg" role="group" aria-label="How to find the food">
      <button type="button" aria-pressed={mode === "search"} onClick={() => onChange("search")}>Search</button>
      <button type="button" aria-pressed={mode === "scan"} onClick={() => onChange("scan")}>Scan barcode</button>
    </div>
  );
}
