"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { PERIODS, type PeriodKey } from "./period";
import { Switch } from "./ui";

/**
 * 7, 30 or 90 days, or all time, for the page it sits on. `fallback` is the
 * window that page opens with. Whatever else is chosen stays chosen: going
 * from 7 days to 30 used to put the page back on its first side.
 */
export function PeriodPicker({ current, fallback = "7" }: { current: string; fallback?: PeriodKey }) {
  const path = usePathname();
  const params = useSearchParams();
  const to = (key: string) => {
    const q = new URLSearchParams(params);
    if (key === fallback) q.delete("period");
    else q.set("period", key);
    return `${path}${q.size ? `?${q}` : ""}`;
  };
  return <Switch label="Period" current={current} options={PERIODS.map((p) => ({ key: p.key, label: p.label, href: to(p.key) }))} />;
}
