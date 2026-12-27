import { OFFICIAL_FARES_FROM, OFFICIAL_TROTRO_FARES } from "@/lib/transit";
import { Field } from "./Field";

export const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
export const txt = (s: string) => s.trim() || null;
/** The lowest is more than the highest. */
export const faresCrossed = (min: string, max: string) => num(min) != null && num(max) != null && num(min)! > num(max)!;

/**
 * What a ride costs. The approved steps come up as suggestions: a fare that
 * is not one of them is worth a second look, because either the route charges
 * something else or it was misheard.
 */
export function FareBoxes({ min, max, onChange }: { min: string; max: string; onChange: (min: string, max: string) => void }) {
  return (
    <>
      <datalist id="fare-steps">
        {OFFICIAL_TROTRO_FARES.map((f) => (
          <option key={f} value={f.toFixed(2)} />
        ))}
      </datalist>
      <Field label="Lowest fare, GHS" help={`The approved fares since ${OFFICIAL_FARES_FROM} are ${OFFICIAL_TROTRO_FARES.map((f) => f.toFixed(2)).join(", ")}.`}>
        <input className="inp" inputMode="decimal" list="fare-steps" placeholder="Not known" value={min} onChange={(e) => onChange(e.target.value, max)} />
      </Field>
      <Field label="Highest fare, GHS">
        <input className="inp" inputMode="decimal" list="fare-steps" placeholder="The same if it is fixed" value={max} onChange={(e) => onChange(min, e.target.value)} />
      </Field>
    </>
  );
}
