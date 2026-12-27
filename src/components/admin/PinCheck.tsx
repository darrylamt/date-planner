"use client";

import { useState } from "react";
import { fold } from "@/lib/fold";
import { AdminLink } from "./AdminLink";
import { Field } from "./Field";
import { FindBox } from "./FindBox";
import { PinField } from "./PinField";
import { Pills, useParam } from "./Pills";
import { postTo } from "./Records";
import { useSettled } from "./settled";
import { Pager, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

interface AreaName {
  id: string;
  name: string;
  town: string;
}

export interface PinRow {
  id: string;
  name: string;
  type: string;
  area: string;
  town: string;
  off: boolean;
  pin: [number, number] | null;
  /** Kilometres from its pin to the middle of its area. */
  away: number | null;
  /** Areas its pin is in or beside. */
  near: (AreaName & { km: number })[];
}

/** Each line: what doesn't agree, and the area its pin is really in. */
export function PinCheck({ rows, areas }: { rows: PinRow[]; areas: AreaName[] }) {
  const [picked, pick] = useParam("show", "far");
  const settled = useSettled<string>(rows);
  const views = [
    { id: "far", label: "Far from its area", on: (r: PinRow) => r.away !== null, none: "Every pin is in its own area." },
    { id: "none", label: "No pin", on: (r: PinRow) => r.pin === null, none: "Every place has a pin." },
  ];
  // Whichever has something in it, unless one was chosen.
  const view = views.find((v) => v.id === picked && rows.some(v.on)) ?? views.find((v) => rows.some(v.on)) ?? views[0];
  const list = usePagedRows(rows.filter(view.on));

  return (
    <>
      <Bar>
        <Pills
          options={views.map((v) => ({ id: v.id, label: v.label, n: rows.filter((r) => v.on(r) && !settled.of(r.id)).length }))}
          current={view.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        // Not cut off at its corners: the box that finds an area opens over them.
        <div className="adm-list" style={{ overflow: "visible" }}>
          {list.pageRows.map((r) => (
            <PinLine key={r.id} row={r} areas={areas} said={settled.of(r.id)} done={(said) => settled.settle(r.id, said)} />
          ))}
        </div>
      ) : (
        <Empty>{view.none}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "place" : "places"} />
    </>
  );
}

function PinLine({ row: r, areas, said, done }: { row: PinRow; areas: AreaName[]; said?: string; done: (said: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (where: { areaId: string } | { lat: number; lng: number }, then: string) => {
    setBusy(true);
    const failed = await postTo("/api/admin/venues/area", { venueId: r.id, ...where });
    setBusy(false);
    setError(failed);
    if (!failed) done(then);
  };

  return (
    <div className={`adm-line px-3.5 py-3 ${said ? "adm-dim" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div className="min-w-[220px] flex-1">
          <AdminLink href={`/admin/${r.type === "stay" ? "stays" : "venues"}/${r.id}`} className="font-semibold hover:underline">
            {r.name}
          </AdminLink>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-mutedbrown">
            <span>
              Filed under {r.area === r.town ? r.town : `${r.area}, ${r.town}`}
              {r.away !== null ? (
                <>
                  .{" "}
                  <a href={`https://www.google.com/maps?q=${r.pin!.join(",")}`} target="_blank" rel="noreferrer" className="text-flame underline underline-offset-2">
                    Its pin
                  </a>{" "}
                  is {r.away} km away.
                </>
              ) : null}
            </span>
            {r.off ? <span className="badge b-off">Switched off</span> : null}
          </div>
        </div>
        {said ? (
          <span className="text-[13.5px] font-semibold">{said}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {r.near.map((a) => (
              <button key={a.id} type="button" className="btn2 btnsm" disabled={busy} onClick={() => void save({ areaId: a.id }, `Moved to ${a.name}`)}>
                Move to {a.name}
              </button>
            ))}
            <button type="button" className={r.near.length ? "adm-quiet" : "btn2 btnsm"} aria-expanded={open} onClick={() => setOpen(!open)}>
              {!r.pin ? "Add its pin" : r.near.length ? "Something else" : "Fix it"}
            </button>
          </div>
        )}
      </div>
      {open && !said ? (
        <div className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <PinField lat="" lng="" onPlace={(p) => p.lat !== null && p.lng !== null && void save({ lat: p.lat, lng: p.lng }, r.pin ? "Pin changed" : "Pin added")} />
          {r.pin ? (
            <Field label="Or its area">
              <FindBox
                rows={areas}
                match={(a, typed) => fold(`${a.name} ${a.town}`).includes(fold(typed))}
                line={(a) => ({ key: a.id, name: a.name, more: a.town })}
                onPick={(a) => void save({ areaId: a.id }, `Moved to ${a.name}`)}
                label={`Move ${r.name} to`}
                placeholder="Type the area"
                none="No area has that name. Add it in Areas."
                least={1}
                disabled={busy}
              />
            </Field>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
    </div>
  );
}
