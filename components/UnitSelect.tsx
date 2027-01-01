// Unit dropdown shared by the log screen and the recipe builder.
import { VOLUME_UNITS, WEIGHT_UNITS, type ServingSizes, type Unit } from "@/lib/units";

export default function UnitSelect({ value, sizes, serving, weight = true, onChange, ...rest }: {
  value: Unit; sizes: ServingSizes; serving: string; weight?: boolean; onChange: (u: Unit) => void;
  id?: string; "aria-label"?: string;
}) {
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value as Unit)}>
      <option value="serving">{serving}</option>
      {weight ? <optgroup label="Weight">{WEIGHT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</optgroup> : null}
      {sizes.ml ? <optgroup label="Volume">{VOLUME_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</optgroup> : null}
    </select>
  );
}

// Asked only when the label doesn't say what a serving weighs.
export function ServingWeight({ id, desc, value, onChange }: { id: string; desc: string; value: string; onChange: (v: string) => void }) {
  return (
    <div style={{ marginTop: 8 }}>
      <label htmlFor={id}>How many grams is {/^\d/.test(desc) ? desc : `one ${desc}`}? You only enter this once.</label>
      <input id={id} inputMode="decimal" value={value} placeholder="Weight of one serving, g" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
