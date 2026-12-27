"use client";

import { useMemo, useState } from "react";
import { fold } from "@/lib/fold";
import { isMobile, phoneDigits, type phoneToCheck } from "@/lib/phoneCheck";
import { safeHref } from "@/lib/safeHref";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { postTo } from "./Records";
import { useSettled } from "./settled";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface PhoneRow {
  id: string;
  name: string;
  area: string;
  town: string;
  /** What the app dials. */
  live: string | null;
  /** Proposed, and waiting. */
  pending: string | null;
  /** The live one was approved by somebody. */
  approved: boolean;
  why: ReturnType<typeof phoneToCheck>;
  reports: number;
  instagram: string | null;
  maps: string | null;
}

type Action = "approve" | "reject" | "clear";

/** The number a line is about: the one waiting, or else the live one. */
const numberOf = (r: PhoneRow) => r.pending ?? r.live ?? "";

/** How a line stands once that was done to it, as the route leaves it (api/admin/phone). */
function after(r: PhoneRow, action: Action): PhoneRow {
  if (action === "approve") return { ...r, live: numberOf(r), pending: null, approved: true, why: null, reports: 0 };
  if (action === "clear") return { ...r, live: null, pending: r.live, approved: false, why: "proposed", reports: 0 };
  if (r.pending) return { ...r, pending: null, why: r.live && !r.approved ? "unapproved" : null };
  return { ...r, live: null, why: null, reports: 0 };
}

/**
 * Phone numbers, the only place one becomes dialable.
 *
 * The reservation flow hands a user to this number over WhatsApp with a
 * message signed "sent via Duro", so an unchecked number is not bad data, it
 * is fraud under our name. Imports, the ingest tool and the verifier can only
 * ever propose; approval happens here and is recorded with who and when.
 */
export function PhoneReview({ rows }: { rows: PhoneRow[] }) {
  const [picked, pick] = useParam("show", "check");
  // Reading 600 venues again after each of 300 presses would cost more than it told anybody.
  const settled = useSettled<{ row: PhoneRow; said: string }>(rows);
  const now = (r: PhoneRow) => settled.of(r.id)?.row ?? r;

  /** Every venue with that number, live or waiting. Two sharing one is how a scammer on several listings looks, or two branches. */
  const holders = useMemo(() => {
    const by = new Map<string, PhoneRow[]>();
    for (const r of rows) for (const d of new Set([phoneDigits(r.live), phoneDigits(r.pending)])) if (d) by.set(d, [...(by.get(d) ?? []), r]);
    return by;
  }, [rows]);
  const twins = (r: PhoneRow) => [...new Set([r.live, r.pending].flatMap((n) => holders.get(phoneDigits(n)) ?? []))].filter((o) => o.id !== r.id);

  const views = [
    // As it was read, or as it is now: what is dealt with here stays put, and what is taken off joins the list.
    { id: "check", label: "To check", on: (r: PhoneRow) => Boolean(r.why || now(r).why), n: rows.filter((r) => now(r).why).length },
    { id: "live", label: "Live", on: (r: PhoneRow) => Boolean(r.live || now(r).live), n: rows.filter((r) => now(r).live).length },
    { id: "twice", label: "On two venues", on: (r: PhoneRow) => twins(r).length > 0, n: rows.filter((r) => twins(r).length > 0).length },
  ];
  const view = views.find((v) => v.id === picked) ?? views[0];
  const here = rows.filter(view.on);
  // The same number together.
  if (view.id === "twice") here.sort((a, b) => phoneDigits(numberOf(a)).localeCompare(phoneDigits(numberOf(b))) || a.name.localeCompare(b.name));

  const list = usePagedRows(here, (r, needle) => {
    const digits = phoneDigits(needle).replace(/^0/, "");
    return fold(`${r.name} ${r.area}`).includes(needle) || (digits.length > 2 && [r.live, r.pending].some((n) => phoneDigits(n).includes(digits)));
  });

  const act = async (r: PhoneRow, action: Action, said: string) => {
    const failed = await postTo("/api/admin/phone", { venueId: r.id, action, number: action === "clear" ? r.live : numberOf(r) });
    if (failed) return failed;
    settled.settle(r.id, { row: after(r, action), said });
    return null;
  };

  return (
    <>
      <Bar>
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Venue, area or number" />
        <Pills
          options={views.map(({ id, label, n }) => ({ id, label, n }))}
          current={view.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        <div className="adm-list">
          {list.pageRows.map((r) => (
            <PhoneLine key={r.id} row={now(r)} said={settled.of(r.id)?.said} twins={twins(r)} live={view.id === "live"} act={act} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : view.id === "live" ? "No number is live yet." : "Every number has been checked."}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "number" : "numbers"} />
    </>
  );
}

function PhoneLine({
  row: r,
  said,
  twins,
  live,
  act,
}: {
  row: PhoneRow;
  /** What was just done about it. */
  said?: string;
  twins: PhoneRow[];
  /** On the list of live ones, where the only thing to do is take one off. */
  live: boolean;
  act: (r: PhoneRow, action: Action, said: string) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const number = live ? (r.live ?? numberOf(r)) : numberOf(r);
  const digits = phoneDigits(number);
  const press = (action: Action, done: string) => async () => {
    setBusy(true);
    setError(await act(r, action, done));
    setBusy(false);
  };
  const waiting = Boolean(r.pending);
  const links: [string, string | undefined][] = [
    ["WhatsApp", isMobile(number) ? `https://wa.me/${digits}` : undefined],
    ["Instagram", r.instagram ? `https://instagram.com/${encodeURIComponent(r.instagram.replace("@", ""))}` : undefined],
    ["Maps", safeHref(r.maps)],
    ["Search", `https://www.google.com/search?q=${encodeURIComponent(`${r.name} ${r.town} phone`)}`],
  ];

  return (
    <div className={`adm-line px-3.5 py-3 ${said ? "adm-dim" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <div className="min-w-[200px] flex-1 max-sm:min-w-full">
          <AdminLink href={`/admin/venues/${r.id}`} className="font-semibold hover:underline">
            {r.name}
          </AdminLink>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-mutedbrown">
            {r.area}
            {r.reports ? <span className="badge b-stale">Reported {r.reports === 1 ? "once" : `${r.reports} times`}</span> : null}
            {r.live && !r.approved && !r.reports && r.why === "unapproved" ? <span className="badge b-stale">Live, never checked</span> : null}
            {twins.length ? <span className="badge b-stale">Also on {twins[0].name}{twins.length > 1 ? ` and ${twins.length - 1} more` : ""}</span> : null}
            {digits && !/^233\d{9}$/.test(digits) ? <span className="badge b-stale">Not a Ghana number</span> : null}
          </div>
        </div>
        <div className={`md:w-[176px] ${number ? "" : "max-md:hidden"}`}>
          <a href={`tel:+${digits}`} className="whitespace-nowrap text-[15px] font-semibold tabular-nums hover:underline">
            {number}
          </a>
          {!live && waiting && r.live && phoneDigits(r.live) !== digits ? <div className="text-[12.5px] text-mutedbrown">Live now: {r.live}</div> : null}
        </div>
        {live ? null : (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] md:w-[264px]">
            {links.map(([name, href]) =>
              href ? (
                <a key={name} href={href} target="_blank" rel="noreferrer" className="text-flame underline underline-offset-2">
                  {name}
                </a>
              ) : null
            )}
          </div>
        )}
        <div className="flex min-h-8 items-center gap-2 max-sm:w-full md:w-[178px] md:justify-end">
          {said ? (
            <span className="text-[13.5px] font-semibold">{said}</span>
          ) : live ? (
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={press("clear", "Off, to check again")}>
              Take it off
            </button>
          ) : (
            <>
              <button type="button" className="btn btnsm" disabled={busy} onClick={press("approve", "Approved")}>
                Approve
              </button>
              <button type="button" className="btn2 btnsm" disabled={busy} onClick={press("reject", waiting ? "Rejected" : "Taken off")}>
                {waiting ? "Reject" : "Take it off"}
              </button>
            </>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
    </div>
  );
}
