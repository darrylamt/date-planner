"use client";

import { useState } from "react";

/* One venue far from its area: move it to one of the areas its pin is near. Busy, then Done or the reason. */
export function AreaCheckRow({ venueId, options }: { venueId: string; options: { id: string; name: string; km: number }[] }) {
  const [state, setState] = useState<string | null>(null);
  async function move(areaId: string, name: string) {
    setState("Moving…");
    const res = await fetch("/api/admin/venues/area", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ venueId, areaId }) }).catch(() => null);
    setState(res?.ok ? `Moved to ${name}.` : "That didn't work. Try again.");
  }
  if (state?.startsWith("Moved")) return <span className="text-[13px] font-semibold text-cocoa">{state}</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((o) => (
        <button key={o.id} type="button" className="btn2 btnsm" disabled={state === "Moving…"} onClick={() => void move(o.id, o.name)}>
          Move to {o.name} <span className="text-mutedbrown">({o.km.toFixed(1)} km)</span>
        </button>
      ))}
      {state ? <span className="text-[13px] text-mutedbrown">{state}</span> : null}
    </div>
  );
}
