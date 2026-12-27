"use client";

import type { ReactNode } from "react";
import { Pills, useParam } from "./Pills";
import { Bar } from "./ui";

/**
 * A page with a few sides to it, one shown at a time (Numbers, 27 Dec 2026).
 * The server sends them all, so changing sides asks it for nothing, and the
 * one that is open is kept in the address. `end` is what sits across from
 * the names: a side can bring its own.
 */
export function Views({ views }: { views: { id: string; label: string; n?: number; body: ReactNode; end?: ReactNode }[] }) {
  const [picked, pick] = useParam("show", views[0].id);
  const view = views.find((v) => v.id === picked) ?? views[0];
  return (
    <>
      <Bar end={view.end}>
        <Pills options={views.map(({ id, label, n }) => ({ id, label, n }))} current={view.id} onPick={pick} />
      </Bar>
      {view.body}
    </>
  );
}
