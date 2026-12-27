"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AdminIcon } from "./AdminIcon";
import { Panel } from "./Panel";
import { Pills, useParam } from "./Pills";
import { SaveBar } from "./SaveBar";
import { OpenRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { useUnsaved } from "./adminLive";
import { Bar, Empty } from "./ui";

/**
 * A list of small things, and the panel each one is changed in. Buses,
 * stations, areas and shops all work this way: press a line, change it,
 * save. Every one of them used to open with its form at the top of the page,
 * and its list a screen further down.
 */
export interface RecordsProps<T, D> {
  rows: T[];
  /** Tells its search apart from another list's on the same page. */
  name?: string;
  id: (row: T) => string;
  /** One of them, and several: ["area", "areas"]. */
  unit: [string, string];
  placeholder: string;
  match: (row: T, needle: string) => boolean;
  /** What the search starts with. */
  start?: string;
  filters?: { id: string; label: string; test: (row: T) => boolean }[];
  /** On the button that adds one. Left out where none can be added. */
  add?: string;
  /** The first is its name, which opens it. The others make way on a phone. */
  columns: { label: string; cell: (row: T) => ReactNode; className?: string }[];
  /** On a phone, what the other columns say, under the name. */
  under: (row: T) => ReactNode;
  tags?: (row: T) => ReactNode;
  dim?: (row: T) => boolean;
  empty: string;
  /** Beside the search. */
  bar?: ReactNode;
  end?: ReactNode;

  title: (row: T) => string;
  note?: (row: T) => ReactNode;
  /** The form's boxes for one, or blank ones. */
  draft: (row: T | null) => D;
  form: (d: D, set: (patch: Partial<D>) => void, row: T | null) => ReactNode;
  /** What has to be put right first, if anything. */
  problem?: (d: D, row: T | null) => string | null;
  /** Saves it, or says why not. */
  save: (d: D, row: T | null) => Promise<string | null>;
  /** `can` leaves the button out for one that has to stay. */
  remove?: { ask: (row: T) => string; run: (row: T) => Promise<string | null>; can?: (row: T) => boolean };
}

/** Open on a blank one. No row has it for an id. */
const NEW = "+";

export function Records<T, D extends object>(p: RecordsProps<T, D>) {
  const [picked, pick] = useParam("show", "all");
  const filter = p.filters?.find((f) => f.id === picked) ?? p.filters?.[0];
  const list = usePagedRows(filter ? p.rows.filter(filter.test) : p.rows, p.match, undefined, p.name, p.start);
  // Which one is open, not the row itself: what is saved from inside the panel then shows in it.
  const [open, setOpen] = useState<string | null>(null);
  const opened = open === null || open === NEW ? null : (p.rows.find((r) => p.id(r) === open) ?? null);
  const [first, ...rest] = p.columns;

  return (
    <>
      <Bar
        end={
          <>
            {p.end}
            {p.add ? (
              <button type="button" className="btn btnsm" onClick={() => setOpen(NEW)}>
                <AdminIcon name="plus" size={15} /> {p.add}
              </button>
            ) : null}
          </>
        }
      >
        {p.rows.length > 7 ? <SearchBox value={list.query} onChange={list.setQuery} placeholder={p.placeholder} /> : null}
        {p.bar}
        {p.filters && filter ? (
          <Pills
            options={p.filters.map((f) => ({ id: f.id, label: f.label, n: p.rows.filter(f.test).length }))}
            current={filter.id}
            onPick={(id) => {
              pick(id);
              list.goTo(0);
            }}
          />
        ) : null}
      </Bar>
      {list.total ? (
        <TableBox>
          <table className="tbl w-full">
            <thead>
              <tr>
                <th>{first.label}</th>
                {rest.map((c) => (
                  <th key={c.label} className={`hidden md:table-cell ${c.className ?? ""}`}>
                    {c.label}
                  </th>
                ))}
                {p.tags ? <th className="hidden sm:table-cell" /> : null}
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((row) => (
                <OpenRow key={p.id(row)} onOpen={() => setOpen(p.id(row))} className={p.dim?.(row) ? "adm-dim" : ""}>
                  <td>
                    <button type="button" className="text-left font-semibold" onClick={() => setOpen(p.id(row))}>
                      {first.cell(row)}
                    </button>
                    {/* A phone has room for one column: the rest goes under the name. */}
                    <div className="mt-0.5 text-[12.5px] text-mutedbrown md:hidden">{p.under(row)}</div>
                    {p.tags ? <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden sm:hidden">{p.tags(row)}</div> : null}
                  </td>
                  {rest.map((c) => (
                    <td key={c.label} className={`hidden md:table-cell ${c.className ?? ""}`}>
                      {c.cell(row) ?? <span className="text-mutedbrown">–</span>}
                    </td>
                  ))}
                  {p.tags ? (
                    <td className="hidden sm:table-cell">
                      <div className="flex flex-wrap justify-end gap-1.5">{p.tags(row)}</div>
                    </td>
                  ) : null}
                </OpenRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "list"}>{list.query ? `Nothing here matches “${list.query}”.` : p.empty}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? p.unit[0] : p.unit[1]} />
      {open === NEW || opened ? <RecordPanel key={open} p={p} row={opened} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function RecordPanel<T, D extends object>({ p, row, onClose }: { p: RecordsProps<T, D>; row: T | null; onClose: () => void }) {
  const router = useRouter();
  const [before] = useState<D>(() => p.draft(row));
  const [d, setD] = useState<D>(before);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(before);
  useUnsaved(dirty);

  async function run(work: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    const failed = await work().catch((e: Error) => e.message || "That didn't work.");
    setBusy(false);
    if (failed) return setError(failed);
    onClose();
    router.refresh();
  }

  return (
    <Panel title={row ? p.title(row) : (p.add ?? "")} note={row ? p.note?.(row) : undefined} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const problem = p.problem?.(d, row);
          if (problem) return setError(problem);
          void run(() => p.save(d, row));
        }}
      >
        <div className="grid gap-x-4 gap-y-4 md:grid-cols-2">{p.form(d, (patch) => setD((cur) => ({ ...cur, ...patch })), row)}</div>
        <SaveBar error={error}>
          {row && p.remove && (p.remove.can?.(row) ?? true) ? (
            <button type="button" className="btn2 btnsm !text-staletext" disabled={busy} onClick={() => window.confirm(p.remove!.ask(row)) && void run(() => p.remove!.run(row))}>
              Delete
            </button>
          ) : null}
          <button type="submit" className="btn btnsm px-7" disabled={busy || !dirty}>
            {busy ? "Saving…" : row ? "Save" : "Add"}
          </button>
        </SaveBar>
      </form>
    </Panel>
  );
}

/** Posts to an admin route, and hands back its answer, or what went wrong. */
export async function askFor<T>(url: string, body: unknown): Promise<{ error: string } | { error: null; data: T }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const said = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? { error: null, data: said as T } : { error: said.error ?? "That didn't work. Try again." };
}

/** The same, where the answer is only whether it worked: null when it did. */
export const postTo = async (url: string, body: unknown): Promise<string | null> => (await askFor(url, body)).error;
