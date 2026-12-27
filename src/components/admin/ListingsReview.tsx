"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fold } from "@/lib/fold";
import { safeHref } from "@/lib/safeHref";
import { Field } from "./Field";
import { Pager, SearchBox, usePagedRows } from "./TableControls";
import { VenueBox, type Place } from "./VenueBox";
import { TICKET_SITES, dayLabel, kindsWith } from "./eventWords";
import { Bar, Empty } from "./ui";

export type Listing = {
  id: string;
  source: "aya" | "passa";
  url: string;
  title: string;
  starts_at: string;
  place_name: string | null;
  place_address: string | null;
  organiser: string | null;
  price_ghs: number | null;
  sold_out: boolean;
  image_url: string | null;
  description: string | null;
  /** The venue its place looks like, to confirm or change. */
  suggested: Place | null;
};

/** What a title says it is, the surest words first. */
const SAYS: [string, RegExp][] = [
  ["comedy", /comedy|comedian|stand-?up/],
  ["film_night", /\bfilms?\b|screening|\bmovies?\b|cinema/],
  ["live_music", /concert|live band|live music|acoustic|unplugged|\bjazz\b|choir/],
  ["festival", /festival|fest\b|carnival/],
  ["arts", /exhibit|gallery|\barts?\b|paint(?!ball)|poetry|theatre|theater/],
  ["food", /brunch|\bfood|dinner|tasting|\bwine\b|cocktail/],
  ["workshop", /workshop|\b(master)?class(es)?\b|bootcamp|conference/],
  ["sports", /\brun\b|marathon|fitness|football|padel|yoga|\bsports?\b/],
];
const PARTY = /party|\brave\b|night|vibes|turn ?up|\bdjs?\b|lounge|\bclub\b|takeover|all (white|black)|afrobeats|amapiano/;

/** A first guess, to change if it is wrong. Most of what these sites sell is parties, so failing the title, the page's own words can say so. */
function guessKind(l: Listing): string {
  const title = l.title.toLowerCase();
  return SAYS.find(([, words]) => words.test(title))?.[0] ?? (PARTY.test(`${title} ${(l.description ?? "").slice(0, 400).toLowerCase()}`) ? "nightlife" : "other");
}

/** "Happy Inn, HH63+FR9, Kasoa, Ghana, Kasoa" as "Happy Inn, Kasoa": each part once, no map code, and everybody knows the country. */
function placeOf(l: Listing): string {
  const parts = [l.place_name ?? "", ...(l.place_address ?? "").split(",")].map((x) => x.trim()).filter((x) => x && x !== "Ghana" && !/^\w{4,}\+\w{2,}/.test(x));
  return parts.filter((x, i) => parts.findIndex((y) => fold(y) === fold(x)) === i).join(", ") || "No place given";
}

/** What the ticketing sites have on that Duro! doesn't yet, soonest first. */
export function ListingsReview({ listings }: { listings: Listing[] }) {
  const list = usePagedRows(listings, (l, needle) => fold([l.title, l.place_name, l.place_address, l.organiser].filter(Boolean).join(" ")).includes(needle), 15);
  return (
    <>
      {listings.length > 5 ? (
        <Bar>
          <SearchBox value={list.query} onChange={list.setQuery} placeholder="Event, place or organiser" />
        </Bar>
      ) : null}
      {list.total ? (
        <div className="grid gap-3">
          {list.pageRows.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      ) : (
        <Empty icon={list.query ? "search" : "check"}>{list.query ? `Nothing here matches “${list.query}”.` : "Nothing waiting. New ones arrive every morning."}</Empty>
      )}
      <Pager {...list.pager} unit="waiting" />
    </>
  );
}

function ListingCard({ listing: l }: { listing: Listing }) {
  const router = useRouter();
  const [venue, setVenue] = useState<Place | null>(l.suggested);
  const [kind, setKind] = useState(() => guessKind(l));
  const [price, setPrice] = useState(l.price_ghs == null ? "" : String(l.price_ghs));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What is on there that day already, when there is something: the same night, or another? */
  const [same, setSame] = useState<{ title: string; start_time: string | null }[] | null>(null);

  async function act(action: "approve" | "reject", force = false) {
    if (action === "approve" && !venue) return setError("Choose its venue first.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "approve" ? { action, id: l.id, venueId: venue!.id, category: kind, price: price.trim() === "" ? null : Number(price), force } : { action, id: l.id }),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { ok?: boolean; error?: string; duplicate?: { title: string; start_time: string | null }[] } | null;
    setBusy(false);
    if (res?.status === 409 && json?.duplicate) return setSame(json.duplicate);
    if (res?.ok && json?.ok) router.refresh();
    else setError(json?.error ?? "That didn't work. Try again.");
  }

  return (
    <article className="adm-card">
      <div className="flex gap-4">
        {l.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.image_url} alt="" className="h-[96px] w-[76px] shrink-0 rounded-lg object-cover" loading="lazy" />
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="text-[15.5px] font-bold leading-snug">{l.title}</h3>
          <p className="mt-0.5 text-[14px]">
            {/* UTC is Accra's time all year. */}
            {dayLabel(l.starts_at.slice(0, 10))}, {l.starts_at.slice(11, 16)} · {placeOf(l)}
          </p>
          <p className="mt-0.5 text-[13px] text-mutedbrown">
            {l.organiser ? `By ${l.organiser} · ` : ""}
            {l.sold_out ? "Sold out · " : ""}
            <a href={safeHref(l.url)} target="_blank" rel="noreferrer" className="font-semibold text-flame hover:underline">
              See it on {TICKET_SITES[l.source] ?? l.source}
            </a>
          </p>
          {l.description ? (
            <details className="adm-fold -ml-2.5 mt-1">
              <summary>What it says</summary>
              <p className="whitespace-pre-line px-2.5 pb-1 pt-1.5 text-[13.5px] leading-relaxed">{l.description}</p>
            </details>
          ) : null}
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 items-end gap-3 lg:grid-cols-[minmax(0,1fr)_180px_110px_auto]">
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <Field label={venue && venue.id === l.suggested?.id ? "Venue (our guess)" : "Venue"}>
            <VenueBox value={venue} onChange={setVenue} start={l.place_name ?? ""} near={l.place_address ?? "Ghana"} />
          </Field>
        </div>
        <Field label="Kind">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {kindsWith(kind).map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ticket, GHS">
          <input className="inp tabular-nums" inputMode="decimal" placeholder="Not known" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        {same ? null : (
          <div className="col-span-2 flex h-[38px] items-center gap-2 lg:col-span-1">
            <button type="button" className="btn btnsm" disabled={busy} onClick={() => void act("approve")}>
              Approve
            </button>
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act("reject")}>
              Reject
            </button>
          </div>
        )}
      </div>

      {same ? (
        <div className="mt-3.5 rounded-xl bg-[#fdf3e2] px-4 py-3 text-[14px]" role="alert">
          <b>Already on there that day:</b> {same.map((d) => `${d.title}${d.start_time ? `, ${d.start_time.slice(0, 5)}` : ""}`).join("; ")}. Is this the same one?
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act("reject")}>
              Yes, reject it
            </button>
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void act("approve", true)}>
              No, add it too
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className="mt-2 text-[13.5px] font-semibold text-staletext" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}
