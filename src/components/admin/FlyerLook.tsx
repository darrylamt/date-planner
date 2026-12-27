"use client";

import { LOOK_FORMATS, LOOK_THEMES, isFormat, type Look } from "@/lib/flyerLook";
import { Seg, useParam } from "./Pills";

/** Kept in the address, so a link or a reload has the same colour. */
export function useLook(): [Look, (patch: Partial<Look>) => void] {
  const [theme, setTheme] = useParam("theme", "rose");
  const [format, setFormat] = useParam("format", "post");
  return [
    { theme: LOOK_THEMES.some((t) => t.id === theme) ? theme : "rose", format: isFormat(format) ? format : "post" },
    (patch) => {
      if (patch.theme) setTheme(patch.theme);
      if (patch.format) setFormat(patch.format);
    },
  ];
}

/** A flyer's colour and shape. The same whatever is on it, so they are chosen beside the picture and not before it. */
export function LookBar({ look, onChange }: { look: Look; onChange: (patch: Partial<Look>) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
      <div role="group" aria-label="Colour" className="flex items-center gap-2.5">
        {LOOK_THEMES.map((t) => (
          <button key={t.id} type="button" className="adm-swatch" aria-pressed={t.id === look.theme} aria-label={t.label} title={t.label} style={{ background: t.swatch }} onClick={() => onChange({ theme: t.id })} />
        ))}
      </div>
      <Seg label="Size" options={LOOK_FORMATS} current={look.format} onPick={(id) => isFormat(id) && onChange({ format: id })} />
    </div>
  );
}
