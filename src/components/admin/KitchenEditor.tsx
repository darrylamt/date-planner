"use client";

import { useMemo, useState } from "react";
import { CUISINE_KINDS } from "@/lib/catalog";
import { fold } from "@/lib/fold";
import { createClient } from "@/lib/supabase/client";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

/**
 * What kind of food every place serves, on one screen.
 *
 * The rules cannot help with the ones nobody has recorded: Pomona is Italian
 * and nothing in the word says so. Somebody has to know, and the only
 * question is how much work it takes them to say it. Opening a venue's form
 * each time was about six presses; here it is one, saved as it is made.
 */
interface Row {
  id: string;
  name: string;
  area: string;
  type: string;
  cuisines: string[];
}

/** Offered as buttons, because most places are one of a dozen things. The box beside them takes anything else. */
const COMMON = ["ghanaian", "west african", "continental", "italian", "lebanese", "chinese", "indian", "japanese", "american", "grill", "seafood", "bakery", "coffee"];
const title = (s: string) => s.replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export function KitchenEditor({ rows }: { rows: Row[] }) {
  const [kinds, setKinds] = useState<Record<string, string[]>>(() => Object.fromEntries(rows.map((r) => [r.id, r.cuisines])));
  /** Filled in on this visit. They stay in the list, or the second kind could never be pressed. */
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [picked, pick] = useParam("show", "empty");

  const visible = useMemo(() => (picked === "all" ? rows : rows.filter((r) => !kinds[r.id]?.length || touched.has(r.id))), [rows, kinds, touched, picked]);
  const list = usePagedRows(visible, (r, needle) => fold(`${r.name} ${r.area} ${(kinds[r.id] ?? []).join(" ")}`).includes(needle));

  async function save(id: string, next: string[]) {
    const was = kinds[id] ?? [];
    setKinds((k) => ({ ...k, [id]: next }));
    setTouched((t) => new Set(t).add(id));
    setError(null);
    const { error } = await createClient().from("venues").update({ cuisines: next }).eq("id", id);
    if (error) {
      setKinds((k) => ({ ...k, [id]: was }));
      setError(error.message);
    }
  }

  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Name, area or cuisine" />
        <Pills
          options={[
            { id: "empty", label: "Not filled in", n: rows.filter((r) => !kinds[r.id]?.length).length },
            { id: "all", label: "All", n: rows.length },
          ]}
          current={picked}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {error ? (
        <p role="alert" className="mb-3 text-[13.5px] font-semibold text-staletext">
          That didn&apos;t save: {error}
        </p>
      ) : null}
      {list.total ? (
        <div className="adm-list">
          {list.pageRows.map((r) => {
            const mine = kinds[r.id] ?? [];
            return (
              <div key={r.id} className="adm-line px-3.5 py-3 lg:flex lg:gap-5">
                <div className="mb-2 lg:mb-0 lg:w-[230px] lg:shrink-0 lg:pt-1">
                  <AdminLink href={`/admin/menu/${r.id}`} className="font-semibold hover:underline">
                    {r.name}
                  </AdminLink>
                  <div className="mt-0.5 text-[13px] text-mutedbrown">
                    {[title(r.type), r.area].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  {[...COMMON, ...mine.filter((k) => !COMMON.includes(k))].map((k) => {
                    const on = mine.includes(k);
                    return (
                      <button key={k} type="button" className="adm-pill adm-pill-sm" aria-pressed={on} onClick={() => void save(r.id, on ? mine.filter((x) => x !== k) : [...mine, k])}>
                        {title(k)}
                      </button>
                    );
                  })}
                  <input
                    key={mine.join()}
                    className="inp !h-[30px] w-[130px] !text-[13px]"
                    list="kitchens"
                    placeholder="Another"
                    aria-label={`Another kind of food at ${r.name}`}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const more = e.target.value.split(",").map((x) => x.trim().toLowerCase()).filter((x) => x && !mine.includes(x));
                      if (more.length) void save(r.id, [...mine, ...more]);
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : "Every place has its cuisine filled in."}</Empty>
      )}
      <datalist id="kitchens">
        {CUISINE_KINDS.filter((k) => !COMMON.includes(k)).map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      <Pager {...list.pager} unit="places" />
    </>
  );
}
