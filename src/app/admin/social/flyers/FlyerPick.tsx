"use client";

import { useState, type ReactNode } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { Field, Tick } from "@/components/admin/Field";
import { FindBox, Found } from "@/components/admin/FindBox";
import { Pills, Seg, useParam } from "@/components/admin/Pills";
import { SaveBar } from "@/components/admin/SaveBar";
import { SearchBox } from "@/components/admin/TableControls";
import { Bar, Empty } from "@/components/admin/ui";
import { filmPoster, filmTimes, filmsTogether, type FilmChoice } from "@/lib/filmFlyers";
import type { Look } from "@/lib/flyerLook";
import { foldIncludes } from "@/lib/fold";
import { MONTH, addDays, inDateOrder, lineupSections, monthOf, rangeLabel, shortDate, weekday, type LineupItem } from "@/lib/lineupText";
import { CTA, WHEN, blankLine, daysLabel, shownIn, windowOf, type EventChoice, type Layout, type PlaceChoice, type Shown } from "./flyerChoices";
import { allPlaces } from "./flyerPlaces";

export type Make = (spec: Record<string, unknown>, caption: string | null) => void;

/** Cards on the page at first, and at a press more. Goes evenly into two and three across. */
const AT_A_TIME = 24;

const FOR_A_PLACE = [
  { id: "spotlight", label: "Place spotlight", hint: "Its photo, what it is, and what two mains cost." },
  { id: "menu", label: "Menu with prices", hint: "The dishes people pick most." },
  { id: "datenight", label: "Date night idea", hint: "Its photo and dinner for two." },
];

const FROM_BLANK: { id: Layout; label: string; hint: string; spec: Record<string, unknown> }[] = [
  { id: "schedule", label: "Schedule", hint: "A ribbon for each date, for a handful.", spec: { title: "Coming up", title2: "in Accra.", sections: [{ rows: [blankLine()] }] } },
  { id: "list", label: "List", hint: "A line for each date, for up to 24.", spec: { title: "Coming up", title2: "in Accra.", sections: [{ rows: [blankLine()] }] } },
  { id: "photo", label: "One photo", hint: "An event or a place, with its title and price.", spec: {} },
  { id: "text", label: "Words only", hint: "An announcement.", spec: { title: "Your news", title2: "goes here." } },
];

/** What the flyer is about: one event or several, a film, a place, or nothing yet. */
export function FlyerPick({ events, films, today, venue, look, onMake }: { events: EventChoice[]; films: FilmChoice[]; today: string; venue: PlaceChoice | null; look: Look; onMake: Make }) {
  // From Ask venues, straight to that place.
  const [from, setFrom] = useParam("from", venue ? "places" : "events");
  const kinds = [
    { id: "events", label: "Events" },
    { id: "movies", label: "Movies" },
    { id: "places", label: "Places" },
    { id: "blank", label: "Blank" },
  ];
  return (
    <>
      <Bar>
        <Seg label="What the flyer is about" options={kinds} current={from} onPick={setFrom} />
      </Bar>
      {from === "movies" ? (
        <Movies films={films} today={today} look={look} onMake={onMake} />
      ) : from === "places" ? (
        <Places start={venue} look={look} onMake={onMake} />
      ) : from === "blank" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FROM_BLANK.map((b) => (
            <Kind key={b.id} label={b.label} hint={b.hint} onPress={() => onMake({ ...look, layout: b.id, cta: CTA, ...b.spec }, null)} />
          ))}
        </div>
      ) : (
        <Events events={events} today={today} look={look} onMake={onMake} />
      )}
    </>
  );
}

/** Filled in on the server from what Duro! has: the event's or the place's own words, its photo, its prices. */
function useFilledIn(look: Look, onMake: Make) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fill = async (kind: "event" | "venue", id: string, type: string) => {
    setBusy(true);
    setError(null);
    const said = await fetch(`/api/admin/social?${new URLSearchParams({ kind, id, type, ...look })}`)
      .then((r) => r.json() as Promise<{ spec?: Record<string, unknown>; caption?: string; error?: string }>)
      .catch(() => ({ error: "That didn't work. Try again." }) as { spec?: undefined; caption?: undefined; error: string });
    setBusy(false);
    if (said.spec) onMake(said.spec, said.caption ?? null);
    else setError(said.error ?? "That didn't work. Try again.");
  };
  return { fill, busy, error };
}

function Events({ events, today, look, onMake }: { events: EventChoice[]; today: string; look: Look; onMake: Make }) {
  const [when, setWhen] = useParam("when", "month");
  const [query, setQuery] = useState("");
  const [repeats, setRepeats] = useState(false);
  const [limit, setLimit] = useState(AT_A_TIME);
  const [picked, setPicked] = useState<Shown[]>([]);
  const { fill, busy, error } = useFilledIn(look, onMake);

  const list = shownIn(events, windowOf(WHEN.find((w) => w.id === when)?.id ?? "month", today), query.trim(), repeats);
  const toggle = (s: Shown) => setPicked((cur) => (cur.some((p) => p.id === s.id) ? cur.filter((p) => p.id !== s.id) : [...cur, s]));

  /** The picked events together, titled by their weekend, their month, or "Coming up". */
  function together(layout: "schedule" | "list") {
    const items = inDateOrder(picked.map((s): LineupItem => ({ title: s.e.title, first: s.first, last: s.last, where: [s.e.venue, s.e.area].filter(Boolean).join(", ") || null, price: s.e.price, eventId: s.id })));
    const start = items[0].first;
    const end = items.reduce((m, i) => (i.last > m ? i.last : m), items[0].last);
    const weekend = end <= addDays(start, 2) && [5, 6, 0].includes(weekday(start));
    onMake(
      {
        ...look,
        layout,
        eyebrow: weekend ? (start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`) : rangeLabel(start, end),
        title: weekend ? "This weekend" : monthOf(start) === monthOf(end) ? MONTH[monthOf(start)] : "Coming up",
        title2: "in Accra.",
        sections: lineupSections(items),
        cta: CTA,
      },
      null
    );
  }

  return (
    <>
      <Bar>
        <SearchBox
          value={query}
          onChange={(q) => {
            setQuery(q);
            setLimit(AT_A_TIME);
          }}
          placeholder="Event, place or area"
        />
        <Pills
          label="When"
          options={WHEN}
          current={when}
          onPick={(id) => {
            setWhen(id);
            setLimit(AT_A_TIME);
          }}
        />
        <Tick checked={repeats} onChange={setRepeats}>
          Weekly and daily ones too
        </Tick>
      </Bar>
      {list.length ? (
        <>
          <p className="mb-3 text-[13.5px] text-mutedbrown">
            {list.length} {list.length === 1 ? "event" : "events"}. Press one for a poster, or several for a schedule.
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {list.slice(0, limit).map((s) => (
              <Pick key={s.id} on={picked.some((p) => p.id === s.id)} onPress={() => toggle(s)}>
                <span className="adm-pick-pic">
                  {s.e.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.e.thumb} alt="" loading="lazy" />
                  ) : (
                    <span className="text-[22px] font-bold">{Number(s.first.slice(8))}</span>
                  )}
                </span>
                <span className="block min-w-0 flex-1 pr-6">
                  <span className="block text-[12.5px] font-semibold text-flame">{[daysLabel(s.first, s.last), s.e.time].filter(Boolean).join(" · ")}</span>
                  <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug">{s.e.title}</span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-mutedbrown">{[s.e.venue ?? s.e.area, s.e.price ?? "no price"].filter(Boolean).join(" · ")}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
                    {s.more ? <span className="badge b-off">{s.more === 1 ? "1 more date" : `${s.more} more dates`}</span> : null}
                    {s.e.activity ? <span className="badge b-off">Class</span> : null}
                    {s.e.thumb ? null : <span className="badge b-stale">No photo</span>}
                  </span>
                </span>
              </Pick>
            ))}
          </div>
        </>
      ) : (
        <Empty icon={query ? "search" : "calendar"}>{query ? `Nothing on these dates matches “${query.trim()}”.` : "Nothing on for these dates."}</Empty>
      )}
      {list.length > limit ? (
        <button type="button" className="btn2 btnsm mt-4" onClick={() => setLimit((n) => n + AT_A_TIME)}>
          Show {Math.min(AT_A_TIME, list.length - limit)} more
        </button>
      ) : null}
      <Chosen names={picked.map((p) => p.e.title)} error={error} onClear={() => setPicked([])}>
        {picked.length === 1 ? (
          <>
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void fill("event", picked[0].id, "savedate")}>
              Save the date
            </button>
            <button type="button" className="btn btnsm" disabled={busy} onClick={() => void fill("event", picked[0].id, "poster")}>
              Poster
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn2 btnsm" onClick={() => together("list")}>
              List
            </button>
            <button type="button" className="btn btnsm" onClick={() => together("schedule")}>
              Schedule
            </button>
          </>
        )}
      </Chosen>
    </>
  );
}

function Movies({ films, today, look, onMake }: { films: FilmChoice[]; today: string; look: Look; onMake: Make }) {
  const [slugs, setSlugs] = useState<string[]>([]);
  if (!films.length) return <Empty icon="calendar">No showtimes right now. They are read from Silverbird every night.</Empty>;
  // In the order they are shown, the biggest first, whatever order they were pressed in.
  const picked = films.filter((f) => slugs.includes(f.slug));
  const cinemas = new Set(films.flatMap((f) => f.cinemas.map((c) => c.id))).size;
  const made = (f: { spec: Record<string, unknown>; caption: string }) => onMake(f.spec, f.caption);
  return (
    <>
      <p className="mb-3 text-[13.5px] text-mutedbrown">
        {films.length} {films.length === 1 ? "film" : "films"} at Silverbird. Press one for its poster or showtimes, or several for what&apos;s on.
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-6">
        {films.map((f) => (
          <Pick key={f.slug} on={slugs.includes(f.slug)} onPress={() => setSlugs((cur) => (cur.includes(f.slug) ? cur.filter((s) => s !== f.slug) : [...cur, f.slug]))} upright>
            <span className="adm-pick-pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.poster ? <img src={f.poster} alt="" loading="lazy" /> : null}
            </span>
            <span className="block min-w-0">
              <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{f.title}</span>
              <span className="mt-0.5 block text-[12.5px] text-mutedbrown">{f.cinemas.map((c) => c.name).join(", ")}</span>
            </span>
          </Pick>
        ))}
      </div>
      <Chosen names={picked.map((f) => f.title)} onClear={() => setSlugs([])}>
        {picked.length === 1 ? (
          <>
            <button type="button" className="btn2 btnsm" onClick={() => made(filmTimes(picked[0], look))}>
              Showtimes
            </button>
            <button type="button" className="btn btnsm" onClick={() => made(filmPoster(picked[0], look, today))}>
              Poster
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn2 btnsm" onClick={() => made(filmsTogether(picked, look, "list", cinemas))}>
              List
            </button>
            <button type="button" className="btn btnsm" onClick={() => made(filmsTogether(picked, look, "schedule", cinemas))}>
              What&apos;s on
            </button>
          </>
        )}
      </Chosen>
    </>
  );
}

function Places({ start, look, onMake }: { start: PlaceChoice | null; look: Look; onMake: Make }) {
  const [place, setPlace] = useState<PlaceChoice | null>(start);
  const [all, setAll] = useState<PlaceChoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { fill, busy, error } = useFilledIn(look, onMake);
  return (
    <>
      <div className="mb-5 max-w-[420px]">
        <Field label="Which place">
          {place ? (
            <Found label="Place" name={place.name} more={place.thumb ? place.area : "no photo"} onChange={() => setPlace(null)} />
          ) : (
            <FindBox
              rows={all}
              failed={failed}
              onOpen={() => void allPlaces().then(setAll, () => setFailed(true))}
              match={(p, typed) => foldIncludes(`${p.name} ${p.area ?? ""}`, typed)}
              line={(p) => ({ key: p.id, name: p.name, more: [p.area, p.thumb ? null : "no photo"].filter(Boolean).join(" · ") })}
              onPick={setPlace}
              label="Place"
              placeholder="Type its name"
              none="No place by that name."
              least={2}
            />
          )}
        </Field>
      </div>
      {/* Shown before a place is chosen, so it is clear what one is for. */}
      <div className="grid gap-3 sm:grid-cols-3">
        {FOR_A_PLACE.map((k) => (
          <Kind key={k.id} label={k.label} hint={k.hint} disabled={!place || busy} onPress={() => place && void fill("venue", place.id, k.id)} />
        ))}
      </div>
      {error ? (
        <p className="mt-3 text-[13.5px] font-semibold text-staletext" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

function Kind({ label, hint, disabled, onPress }: { label: string; hint: string; disabled?: boolean; onPress: () => void }) {
  return (
    <button type="button" className="adm-tile text-left" disabled={disabled} onClick={onPress}>
      <span className="block text-[15px] font-semibold">{label}</span>
      <span className="mt-0.5 block text-[13px] text-mutedbrown">{hint}</span>
    </button>
  );
}

function Pick({ on, onPress, upright, children }: { on: boolean; onPress: () => void; upright?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`adm-pick ${upright ? "adm-pick-up" : ""}`} aria-pressed={on} onClick={onPress}>
      {children}
      {on ? (
        <span className="adm-pick-tick">
          <AdminIcon name="check" size={13} />
        </span>
      ) : null}
    </button>
  );
}

/** What is picked and what can be made of it, at the foot of the screen for as long as something is. */
function Chosen({ names, error, onClear, children }: { names: string[]; error?: string | null; onClear: () => void; children: ReactNode }) {
  if (!names.length) return null;
  return (
    <SaveBar
      error={error}
      note={
        <span className="flex items-center gap-1">
          <span className="line-clamp-1 font-semibold text-ink">{names.length === 1 ? names[0] : `${names.length} picked`}</span>
          <button type="button" className="adm-quiet" onClick={onClear}>
            Clear
          </button>
        </span>
      }
    >
      {children}
    </SaveBar>
  );
}
