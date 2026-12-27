"use client";

import { useEffect, useMemo, useState } from "react";
import { flyerParam } from "@/lib/flyerLink";
import { CopyBox } from "@/components/admin/CopyBox";
import { FlyerImage } from "@/components/admin/FlyerImage";
import { foldIncludes } from "@/lib/fold";
import { filmPoster, filmTimes, filmsTogether, type FilmChoice, type FilmFlyer } from "@/lib/filmFlyers";
import { DAY, MONTH, SCHEDULE_ROWS, addDays, datesOf, lineupCaption, lineupSections, monthOf, rangeLabel, shortDate, weekday, type LineupItem } from "@/lib/lineupText";

/** A film's poster is named by one of its showings. */
export type PhotoChoice = { kind: "event" | "venue" | "film"; id: string; label: string };

/** An event to pick: one entry however many dates it has. */
export type EventChoice = {
  title: string;
  /** Every upcoming date, first first, each with its own event row. */
  on: { date: string; id: string }[];
  /** The dates run without a gap: one event over days (a festival), not a weekly night. */
  run: boolean;
  time: string | null;
  venue: string | null;
  area: string | null;
  price: string | null;
  thumb: string | null;
  hasPhoto: boolean;
  activity: boolean;
};

export type PlaceChoice = { id: string; name: string; area: string | null; type: string; thumb: string | null; hasPhoto: boolean };

type Layout = "schedule" | "list" | "photo" | "text";
type Row = { date: string; title: string; day: string; sub: string };
type Section = { heading: string; rows: Row[] };
type Format = "post" | "story" | "square";

const THEMES = [
  { id: "rose", label: "Duro rose", swatch: "#E11D48" },
  { id: "sunset", label: "Sunset", swatch: "#FF6A2B" },
  { id: "night", label: "Night", swatch: "#170C2C" },
  { id: "gold", label: "Gold", swatch: "#F2C14E" },
  { id: "green", label: "Green", swatch: "#1F7A4D" },
] as const;
const FORMATS = [
  { id: "post", label: "Post 4:5", aspect: "aspect-[4/5]" },
  { id: "story", label: "Story 9:16", aspect: "aspect-[9/16]" },
  { id: "square", label: "Square", aspect: "aspect-square" },
] as const;
const LAYOUTS: { id: Layout; label: string; hint: string }[] = [
  { id: "schedule", label: "Schedule", hint: "Ribbons with a date block each, for a handful of dates." },
  { id: "list", label: "List", hint: "A big title and a line per date, for up to 24." },
  { id: "photo", label: "Event or place", hint: "One photo from Duro!, a title and a price." },
  { id: "text", label: "Announcement", hint: "Words only. A date as the title, like 19 Dec., draws a calendar page." },
];

const blankRow = (): Row => ({ date: "", title: "", day: "", sub: "" });
const isFormat = (f: string): f is Format => f === "post" || f === "story" || f === "square";

function Choices<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly { id: T; label: string; swatch?: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="font-semibold">{label}</span>
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} className={value === o.id ? "btn btnsm" : "btn2 btnsm"}>
          {o.swatch ? <span className="mr-1.5 inline-block h-3 w-3 rounded-full align-middle ring-1 ring-black/20" style={{ background: o.swatch }} /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/*
 * The Flyer maker's form and live preview. Everything is held as one spec
 * and sent to /api/flyer, which draws the same picture the download gives.
 * The preview waits half a second after typing, so it is not redrawn per key.
 */
function Editor({ photos, events, initial }: { photos: PhotoChoice[]; events: EventChoice[]; initial: unknown }) {
  const start = (initial ?? {}) as Record<string, unknown>;
  const [layout, setLayout] = useState<Layout>((["schedule", "list", "photo", "text"] as const).find((l) => l === start.layout) ?? "schedule");
  const [theme, setTheme] = useState<string>(typeof start.theme === "string" ? start.theme : "rose");
  const [format, setFormat] = useState<string>(typeof start.format === "string" ? start.format : "post");
  const [eyebrow, setEyebrow] = useState(typeof start.eyebrow === "string" ? start.eyebrow : "");
  const [title, setTitle] = useState(typeof start.title === "string" ? start.title : "Party");
  const [title2, setTitle2] = useState(typeof start.title2 === "string" ? start.title2 : "season.");
  const [cta, setCta] = useState(typeof start.cta === "string" ? start.cta : "Plan it on the Duro! app");
  const [sections, setSections] = useState<Section[]>(
    Array.isArray(start.sections) && start.sections.length
      ? (start.sections as { heading?: string; rows: Partial<Row>[] }[]).map((s) => ({ heading: s.heading ?? "", rows: s.rows.map((r) => ({ ...blankRow(), ...r })) }))
      : [{ heading: "", rows: [blankRow(), blankRow(), blankRow()] }]
  );
  const [sub, setSub] = useState(typeof start.sub === "string" ? start.sub : "");
  const [chip, setChip] = useState(typeof start.chip === "string" ? start.chip : "");
  const [badge, setBadge] = useState(typeof start.badge === "string" ? start.badge : "");
  const [body, setBody] = useState(typeof start.body === "string" ? start.body : "");
  const [photo, setPhoto] = useState<PhotoChoice | null>(() => {
    if (typeof start.filmId === "string") return photos.find((p) => p.id === start.filmId) ?? { kind: "film", id: start.filmId, label: "The film's poster" };
    const id = typeof start.eventId === "string" ? start.eventId : typeof start.venueId === "string" ? start.venueId : null;
    if (!id) return null;
    return photos.find((p) => p.id === id) ?? { kind: typeof start.eventId === "string" ? "event" : "venue", id, label: "The chosen photo" };
  });
  const [photoQuery, setPhotoQuery] = useState("");
  const lineup = layout === "list" || layout === "schedule";

  const spec = useMemo(() => {
    const common = { theme, format, eyebrow: eyebrow || undefined, cta: cta || undefined };
    if (layout === "list" || layout === "schedule") {
      return {
        ...common,
        layout,
        title,
        title2: title2 || undefined,
        sections: sections
          .map((s) => ({
            heading: s.heading || undefined,
            rows: s.rows.filter((r) => r.title.trim()).map((r) => ({ date: r.date, title: r.title, day: r.day || undefined, sub: r.sub || undefined })),
          }))
          .filter((s) => s.rows.length),
      };
    }
    if (layout === "photo") {
      return {
        ...common,
        layout,
        title,
        sub: sub || undefined,
        chip: chip || undefined,
        badge: badge || undefined,
        ...(photo ? (photo.kind === "event" ? { eventId: photo.id } : photo.kind === "film" ? { filmId: photo.id } : { venueId: photo.id }) : {}),
      };
    }
    return { ...common, layout, title, title2: title2 || undefined, body: body || undefined };
  }, [layout, theme, format, eyebrow, cta, title, title2, sections, sub, chip, badge, body, photo]);

  const [shown, setShown] = useState(() => flyerParam(spec));
  useEffect(() => {
    const t = setTimeout(() => setShown(flyerParam(spec)), 500);
    return () => clearTimeout(t);
  }, [spec]);

  const matches = photoQuery.trim().length >= 2 ? photos.filter((p) => foldIncludes(p.label, photoQuery.trim())).slice(0, 12) : [];
  const aspect = FORMATS.find((f) => f.id === format)?.aspect ?? "aspect-[4/5]";
  const input = "w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-[14px]";
  const label = "text-[12px] font-bold uppercase tracking-[0.06em] text-mutedbrown";
  const rowCount = sections.reduce((n, s) => n + s.rows.filter((r) => r.title.trim()).length, 0);
  const holds = SCHEDULE_ROWS[isFormat(format) ? format : "post"];

  const setRow = (si: number, ri: number, patch: Partial<Row>) =>
    setSections((cur) => cur.map((s, i) => (i === si ? { ...s, rows: s.rows.map((r, j) => (j === ri ? { ...r, ...patch } : r)) } : s)));
  /** A line moved up (-1) or down (+1) within its section. */
  const moveRow = (si: number, ri: number, by: -1 | 1) =>
    setSections((cur) =>
      cur.map((s, i) => {
        if (i !== si || ri + by < 0 || ri + by >= s.rows.length) return s;
        const rows = [...s.rows];
        [rows[ri], rows[ri + by]] = [rows[ri + by], rows[ri]];
        return { ...s, rows };
      })
    );

  /*
   * An event from Duro! as a line, filled in as a lineup fills it: its dates,
   * its day, where and the price. Into an empty line if there is one, else at
   * the end of the last section.
   */
  const [rowQuery, setRowQuery] = useState("");
  const rowMatches =
    rowQuery.trim().length >= 2 ? events.filter((e) => foldIncludes(`${e.title} ${e.venue ?? ""} ${e.area ?? ""}`, rowQuery.trim())).slice(0, 8) : [];
  const totalRows = sections.reduce((n, x) => n + x.rows.length, 0);
  function addEvent(e: EventChoice) {
    const first = e.on[0].date;
    const last = e.run ? e.on[e.on.length - 1].date : first;
    const { date, day } = datesOf(first, last);
    const row: Row = { date, title: e.title, day, sub: [[e.venue, e.area].filter(Boolean).join(", "), e.price].filter(Boolean).join(" · ") };
    setSections((cur) => {
      const si = cur.length - 1;
      const empty = cur[si].rows.findIndex((r) => !r.title.trim());
      return cur.map((x, i) =>
        i !== si ? x : { ...x, rows: empty >= 0 ? x.rows.map((r, j) => (j === empty ? row : r)) : [...x.rows, row] }
      );
    });
    setRowQuery("");
  }

  return (
    <div className="mt-3 grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="grid content-start gap-5">
        <div className="card grid gap-3 p-4">
          <div className={label}>Layout</div>
          <div className="flex flex-wrap gap-2">
            {LAYOUTS.map((l) => (
              <button key={l.id} type="button" onClick={() => setLayout(l.id)} className={layout === l.id ? "btn btnsm" : "btn2 btnsm"} title={l.hint}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-mutedbrown">{LAYOUTS.find((l) => l.id === layout)?.hint}</p>
          <Choices label="Colour" value={theme} onChange={setTheme} options={THEMES} />
          <Choices label="Size" value={format} onChange={setFormat} options={FORMATS} />
        </div>

        <div className="card grid gap-3 p-4">
          <label className="grid gap-1">
            <span className={label}>{layout === "photo" ? "Small line over the title" : "Small line on top"}</span>
            <input className={input} value={eyebrow} maxLength={60} onChange={(e) => setEyebrow(e.target.value)} placeholder={layout === "photo" ? "Gerry's, Osu" : "December 2026"} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className={label}>Title</span>
              <input className={input} value={title} maxLength={layout === "photo" ? 70 : layout === "text" ? 50 : 30} onChange={(e) => setTitle(e.target.value)} />
            </label>
            {layout !== "photo" ? (
              <label className="grid gap-1">
                <span className={label}>Second part, in the other colour</span>
                <input className={input} value={title2} maxLength={layout === "text" ? 50 : 30} onChange={(e) => setTitle2(e.target.value)} />
              </label>
            ) : null}
          </div>

          {layout === "photo" ? (
            <>
              <div className="grid gap-1">
                <span className={label}>Photo, from Duro!</span>
                {photo ? (
                  <div className="flex items-center gap-2 text-[14px]">
                    <span className="font-semibold">{photo.label}</span>
                    <button type="button" className="btn2 btnsm" onClick={() => setPhoto(null)}>
                      Change
                    </button>
                  </div>
                ) : (
                  <>
                    <input className={input} value={photoQuery} onChange={(e) => setPhotoQuery(e.target.value)} placeholder="Search an event, a film or a place" />
                    {matches.length ? (
                      <div className="grid gap-1 rounded-lg border border-black/10 bg-white p-1">
                        {matches.map((m) => (
                          <button
                            key={`${m.kind}-${m.id}`}
                            type="button"
                            className="rounded-md px-2 py-1.5 text-left text-[14px] hover:bg-black/[0.04]"
                            onClick={() => {
                              setPhoto(m);
                              setPhotoQuery("");
                              if (!title || title === "Party") setTitle(m.label.split(" · ")[0]);
                            }}
                          >
                            <span className="mr-2 text-[11px] font-bold uppercase text-mutedbrown">{m.kind === "event" ? "Event" : m.kind === "film" ? "Film" : "Place"}</span>
                            {m.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
              <label className="grid gap-1">
                <span className={label}>Line under the title</span>
                <input className={input} value={sub} maxLength={90} onChange={(e) => setSub(e.target.value)} placeholder="Bring a friend: the beads are on us" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className={label}>Price or highlight</span>
                  <input className={input} value={chip} maxLength={50} onChange={(e) => setChip(e.target.value)} placeholder="GHS 50 a person" />
                </label>
                <label className="grid gap-1">
                  <span className={label}>Date sticker or badge</span>
                  <input className={input} value={badge} maxLength={50} onChange={(e) => setBadge(e.target.value)} placeholder="Saturday 19 Dec, 8pm" />
                </label>
              </div>
              <p className="text-[12px] text-mutedbrown">A badge written as a day and date, like Saturday 19 Dec, 8pm, becomes a round date sticker with the time beside the price.</p>
            </>
          ) : null}

          {layout === "text" ? (
            <label className="grid gap-1">
              <span className={label}>Words</span>
              <textarea className={`${input} min-h-[110px]`} value={body} maxLength={240} onChange={(e) => setBody(e.target.value)} />
            </label>
          ) : null}

          <label className="grid gap-1">
            <span className={label}>Footer button</span>
            <input className={input} value={cta} maxLength={50} onChange={(e) => setCta(e.target.value)} />
          </label>
        </div>

        {lineup ? (
          <div className="grid gap-4">
            {layout === "schedule" && rowCount > holds ? (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200">
                A schedule holds about {holds} dates on this size; the ones after that are left off. Use a story ({SCHEDULE_ROWS.story}), or the List layout.
              </div>
            ) : null}
            {sections.map((s, si) => (
              <div key={si} className="card grid gap-2 p-4">
                <div className="flex items-center gap-2">
                  <input
                    className={input}
                    value={s.heading}
                    maxLength={20}
                    placeholder={layout === "schedule" ? "Heading (lists only; a schedule shows the month on each date)" : "Heading, e.g. DECEMBER (optional)"}
                    onChange={(e) => setSections((cur) => cur.map((x, i) => (i === si ? { ...x, heading: e.target.value } : x)))}
                  />
                  {sections.length > 1 ? (
                    <button type="button" className="btn2 btnsm" onClick={() => setSections((cur) => cur.filter((_, i) => i !== si))}>
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="hidden grid-cols-[110px_1fr_70px_1fr_96px] gap-2 text-[11px] font-bold uppercase text-mutedbrown sm:grid">
                  <span>Date</span>
                  <span>Name</span>
                  <span>Day</span>
                  <span>Small line</span>
                  <span />
                </div>
                {s.rows.map((r, ri) => (
                  <div key={ri} className="grid grid-cols-2 gap-2 border-b border-black/5 pb-2 last:border-0 sm:grid-cols-[110px_1fr_70px_1fr_96px] sm:border-0 sm:pb-0">
                    <input className={input} value={r.date} maxLength={16} placeholder="20 Nov" onChange={(e) => setRow(si, ri, { date: e.target.value })} />
                    <input className={input} value={r.title} maxLength={60} placeholder="Name" onChange={(e) => setRow(si, ri, { title: e.target.value })} />
                    <input className={input} value={r.day} maxLength={12} placeholder="Fri" onChange={(e) => setRow(si, ri, { day: e.target.value })} />
                    <input className={input} value={r.sub} maxLength={80} placeholder="Where · price" onChange={(e) => setRow(si, ri, { sub: e.target.value })} />
                    <div className="col-span-2 flex items-center justify-end gap-1 sm:col-span-1">
                      <button type="button" aria-label="Move line up" title="Move up" disabled={ri === 0} className="h-8 w-8 rounded-md text-[16px] text-mutedbrown hover:bg-black/[0.05] disabled:opacity-30" onClick={() => moveRow(si, ri, -1)}>
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label="Move line down"
                        title="Move down"
                        disabled={ri === s.rows.length - 1}
                        className="h-8 w-8 rounded-md text-[16px] text-mutedbrown hover:bg-black/[0.05] disabled:opacity-30"
                        onClick={() => moveRow(si, ri, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        aria-label="Remove line"
                        title="Remove"
                        className="h-8 w-8 rounded-md text-[18px] text-mutedbrown hover:bg-black/[0.05]"
                        onClick={() => setSections((cur) => cur.map((x, i) => (i === si ? { ...x, rows: x.rows.filter((_, j) => j !== ri) } : x)))}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn2 btnsm"
                    disabled={sections.reduce((n, x) => n + x.rows.length, 0) >= 24}
                    onClick={() => setSections((cur) => cur.map((x, i) => (i === si ? { ...x, rows: [...x.rows, blankRow()] } : x)))}
                  >
                    + Line
                  </button>
                </div>
              </div>
            ))}
            {sections.length < 4 && layout === "list" ? (
              <button type="button" className="btn2 btnsm justify-self-start" onClick={() => setSections((cur) => [...cur, { heading: "", rows: [blankRow()] }])}>
                + Section (a month, say)
              </button>
            ) : null}
            <div className="card grid gap-2 p-4">
              <span className={label}>Add an event from Duro!</span>
              <input
                className={input}
                value={rowQuery}
                disabled={totalRows >= 24}
                onChange={(e) => setRowQuery(e.target.value)}
                placeholder={totalRows >= 24 ? "24 lines is the most a picture holds" : "Search the next 60 days by name, place or area"}
              />
              {rowMatches.length ? (
                <div className="grid gap-1 rounded-lg border border-black/10 bg-white p-1">
                  {rowMatches.map((e) => (
                    <button key={e.on[0].id} type="button" className="rounded-md px-2 py-1.5 text-left text-[14px] hover:bg-black/[0.04]" onClick={() => addEvent(e)}>
                      <span className="mr-2 text-[12px] font-semibold text-flame">{dateLabel(e.on[0].date, e.run ? e.on[e.on.length - 1].date : e.on[0].date)}</span>
                      <span className="font-semibold">{e.title}</span>
                      <span className="text-mutedbrown">{[e.venue, e.price].filter(Boolean).length ? ` · ${[e.venue, e.price].filter(Boolean).join(" · ")}` : ""}</span>
                    </button>
                  ))}
                </div>
              ) : rowQuery.trim().length >= 2 ? (
                <div className="text-[13px] text-mutedbrown">Nothing on by that name in the next 60 days.</div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        <FlyerImage src={`/api/flyer?d=${shown}`} name={`duro-${layout}-${new Date().toISOString().slice(0, 10)}.png`} alt="Flyer preview" aspect={aspect} wide />
        <p className="mt-2 text-[12px] text-mutedbrown">
          Tap the picture to see it large; on a phone, press and hold it there to save it to Photos. Long names are shortened with … to fit. Prices show as GHS, because
          the font has no cedi sign.
        </p>
      </div>
    </div>
  );
}

const QUICK_EVENT = [
  { id: "poster", label: "Event poster", hint: "Its picture framed whole, a date sticker, the price." },
  { id: "savedate", label: "Save the date", hint: "A calendar page with the date, and what it is." },
];
const QUICK_PLACE = [
  { id: "spotlight", label: "Place spotlight", hint: "Its photo, what it is, two mains from its menu." },
  { id: "menu", label: "Menu with prices", hint: "Its most picked dishes, priced." },
  { id: "datenight", label: "Date night idea", hint: "Its photo and dinner for two." },
];

type When = "weekend" | "week" | "month" | "all";
const WHEN: { id: When; label: string }[] = [
  { id: "weekend", label: "This weekend" },
  { id: "week", label: "Next 7 days" },
  { id: "month", label: "Next 30 days" },
  { id: "all", label: "Next 60 days" },
];

/** The dates a window covers: Friday to Sunday for the weekend (the coming one, Monday to Thursday). */
function windowOf(when: When, today: string): [string, string] {
  if (when === "weekend") {
    const d = weekday(today);
    const fri = addDays(today, d === 0 ? -2 : 5 - d);
    return [fri < today ? today : fri, addDays(fri, 2)];
  }
  return [today, addDays(today, when === "week" ? 6 : when === "month" ? 29 : 60)];
}

/** What a card shows for its window: the whole run of a festival, or the first date of a repeating one in it. */
type Shown = { e: EventChoice; key: string; id: string; first: string; last: string; more: number };

const dateLabel = (first: string, last: string) =>
  first === last ? `${DAY[weekday(first)]} ${shortDate(first)}` : `${DAY[weekday(first)]}–${DAY[weekday(last)]} ${shortDate(first).split(" ")[0]}–${shortDate(last)}`;

/**
 * The Flyer maker (owner, 15 Nov 2026; picker redone 18 Dec 2026). First,
 * the quick way: browse what is on by date, with photos, and pick one event
 * for a poster or several for a schedule, or search a place for its
 * spotlight or menu. The flyer and its caption are filled in from Duro!;
 * then change anything below, or start from blank.
 */
export function FlyerMaker({
  events,
  places,
  films,
  photos,
  initial,
  pickPlace = null,
  today,
}: {
  events: EventChoice[];
  places: PlaceChoice[];
  films: FilmChoice[];
  photos: PhotoChoice[];
  initial: unknown;
  pickPlace?: PlaceChoice | null;
  today: string;
}) {
  const [seed, setSeed] = useState<{ n: number; spec: unknown; caption: string | null }>({ n: 0, spec: initial, caption: null });
  // Opened from Edit on Social posts: straight to the editor, past the picker.
  const editing = initial != null;
  useEffect(() => {
    if (editing) document.getElementById("flyer-editor")?.scrollIntoView({ block: "start" });
  }, [editing]);
  // Venue outreach's "Make their flyer" opens here on that place.
  const [tab, setTab] = useState<"events" | "movies" | "places">(pickPlace ? "places" : "events");
  const [theme, setTheme] = useState<string>("rose");
  const [format, setFormat] = useState<Format>("post");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [when, setWhen] = useState<When>("month");
  const [query, setQuery] = useState("");
  const [repeats, setRepeats] = useState(false);
  const [picked, setPicked] = useState<Shown[]>([]);
  const [limit, setLimit] = useState(30);

  const [pickedFilms, setPickedFilms] = useState<string[]>([]);
  // In the order they are shown, the biggest first, whatever order they were tapped in.
  const chosenFilms = films.filter((f) => pickedFilms.includes(f.slug));
  const cinemaCount = new Set(films.flatMap((f) => f.cinemas.map((c) => c.id))).size;
  const made = (f: FilmFlyer) => show(f.spec, f.caption);

  const [placeQuery, setPlaceQuery] = useState("");
  const [place, setPlace] = useState<PlaceChoice | null>(pickPlace);

  const [from, to] = windowOf(when, today);
  const list = useMemo(() => {
    const q = query.trim();
    const out: Shown[] = [];
    for (const e of events) {
      // Weekly and daily ones only when asked for: they are not news.
      const weekly = !e.run && e.on.length >= 3;
      if (weekly && !repeats) continue;
      if (q && !foldIncludes(`${e.title} ${e.venue ?? ""} ${e.area ?? ""}`, q)) continue;
      if (e.run) {
        const first = e.on[0].date;
        const last = e.on[e.on.length - 1].date;
        if (last < from || first > to) continue;
        out.push({ e, key: e.on[0].id, id: e.on[0].id, first, last, more: 0 });
      } else {
        const inside = e.on.filter((o) => o.date >= from && o.date <= to);
        if (!inside.length) continue;
        out.push({ e, key: inside[0].id, id: inside[0].id, first: inside[0].date, last: inside[0].date, more: e.on.length - 1 });
      }
    }
    return out.sort((a, b) => a.first.localeCompare(b.first) || Number(!a.e.run) - Number(!b.e.run) || a.e.title.localeCompare(b.e.title));
  }, [events, query, repeats, from, to]);

  const placeMatches = placeQuery.trim().length >= 2 ? places.filter((p) => foldIncludes(`${p.name} ${p.area ?? ""}`, placeQuery.trim())).slice(0, 12) : [];
  const isPicked = (s: Shown) => picked.some((p) => p.key === s.key);
  const toggle = (s: Shown) => setPicked((cur) => (cur.some((p) => p.key === s.key) ? cur.filter((p) => p.key !== s.key) : [...cur, s]));
  const holds = SCHEDULE_ROWS[format];

  function show(spec: unknown, caption: string | null) {
    setSeed((s) => ({ n: s.n + 1, spec, caption }));
    setTimeout(() => document.getElementById("flyer-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function quick(kind: "event" | "venue", id: string, type: string) {
    setBusy(type);
    setError(null);
    try {
      const res = await fetch(`/api/admin/social?${new URLSearchParams({ kind, id, type, theme, format })}`);
      const json = (await res.json()) as { spec?: unknown; caption?: string; error?: string };
      if (!res.ok || !json.spec) throw new Error(json.error ?? "That did not work.");
      show(json.spec, json.caption ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy(null);
    }
  }

  /** The picked events as a lineup, in date order: titled by the weekend, the month, or "Coming up". */
  function lineupOf(layout: "schedule" | "list") {
    const items: LineupItem[] = [...picked]
      .sort((a, b) => a.first.localeCompare(b.first) || a.e.title.localeCompare(b.e.title))
      .map((s) => ({ title: s.e.title, first: s.first, last: s.last, where: [s.e.venue, s.e.area].filter(Boolean).join(", ") || null, price: s.e.price, eventId: s.id }));
    const start = items[0].first;
    const end = items.reduce((m, i) => (i.last > m ? i.last : m), items[0].last);
    const weekend = end <= addDays(start, 2) && [5, 6, 0].includes(weekday(start));
    const title = weekend ? "This weekend" : monthOf(start) === monthOf(end) ? MONTH[monthOf(start)] : "Coming up";
    const eyebrow = weekend ? (start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`) : rangeLabel(start, end);
    const spec = { layout, theme, format, eyebrow, title, title2: "in Accra.", sections: lineupSections(items), cta: "Plan it on the Duro! app" };
    show(spec, lineupCaption(`${title} in Accra,`, start, end, items));
  }

  const tag = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

  return (
    <>
      <div className="card mt-5 grid gap-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="text-[16px] font-bold">Quick flyer</div>
          <div className="ml-auto flex gap-1 rounded-full bg-black/[0.05] p-1 text-[13px] font-semibold">
            {(["events", "movies", "places"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-full px-3 py-1 ${tab === t ? "bg-white shadow-sm" : "text-mutedbrown"}`}>
                {t === "events" ? "Events" : t === "movies" ? "Movies" : "Places"}
              </button>
            ))}
          </div>
        </div>

        {tab === "events" ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {WHEN.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setWhen(w.id);
                    setLimit(30);
                  }}
                  className={when === w.id ? "btn btnsm" : "btn2 btnsm"}
                >
                  {w.label}
                </button>
              ))}
              <label className="ml-1 flex items-center gap-1.5 text-[13px]">
                <input type="checkbox" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} />
                Weekly and daily ones too
              </label>
            </div>
            <input
              className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-[14px]"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(30);
              }}
              placeholder="Search events, places or areas"
            />
            <div className="text-[12px] text-mutedbrown">
              {list.length} {list.length === 1 ? "event" : "events"}, {from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`}. Tap to pick: one for a poster, several for a
              schedule.
            </div>
            {list.length ? (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {list.slice(0, limit).map((s) => {
                  const on = isPicked(s);
                  const where = [s.e.venue, s.e.area].filter(Boolean).join(", ");
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggle(s)}
                      aria-pressed={on}
                      // The tint is a style: the admin sheet turns any bg-flame class into solid accent.
                      style={on ? { background: "var(--a-accent-faint)" } : undefined}
                      className={`relative flex gap-3 rounded-xl border p-2 text-left transition ${on ? "border-flame ring-2 ring-flame/40" : "border-black/10 bg-white hover:border-black/30"}`}
                    >
                      <div className="relative h-[76px] w-[76px] flex-none overflow-hidden rounded-lg bg-black/[0.06]">
                        {s.e.thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.e.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center text-mutedbrown">
                            <span className="text-[11px] font-bold uppercase">{MONTH[monthOf(s.first)].slice(0, 3)}</span>
                            <span className="text-[24px] font-extrabold leading-none">{Number(s.first.slice(8))}</span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="text-[12px] font-semibold text-flame">
                          {dateLabel(s.first, s.last)}
                          {s.e.time ? ` · ${s.e.time}` : ""}
                        </div>
                        <div className="line-clamp-2 text-[14px] font-bold leading-snug">{s.e.title}</div>
                        <div className="truncate text-[12px] text-mutedbrown">{[where, s.e.price ?? "No price yet"].filter(Boolean).join(" · ")}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.more ? <span className={`${tag} bg-black/[0.06]`}>+{s.more} more {s.more === 1 ? "date" : "dates"}</span> : null}
                          {s.e.activity ? <span className={`${tag} bg-sky-100 text-sky-900`}>Class</span> : null}
                          {!s.e.hasPhoto ? <span className={`${tag} bg-amber-100 text-amber-900`}>No photo</span> : null}
                        </div>
                      </div>
                      <span
                        className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold ${on ? "border-flame bg-flame text-white" : "border-black/20 bg-white text-transparent"}`}
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg bg-black/[0.03] p-4 text-[14px] text-mutedbrown">Nothing on for these dates{query ? " with that name" : ""}.</div>
            )}
            {list.length > limit ? (
              <button type="button" className="btn2 btnsm justify-self-start" onClick={() => setLimit((n) => n + 30)}>
                Show {Math.min(30, list.length - limit)} more
              </button>
            ) : null}

            <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-3 rounded-b-xl border-t border-black/10 bg-white/95 px-4 py-3 backdrop-blur">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Choices label="Colour" value={theme} onChange={setTheme} options={THEMES} />
                <Choices label="Size" value={format} onChange={(f) => setFormat(f as Format)} options={FORMATS} />
              </div>
              {picked.length === 0 ? (
                <div className="text-[13px] text-mutedbrown">Pick one event for a poster or a save the date, or several for a schedule.</div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold">
                    {picked.length} picked{picked.length === 1 ? `: ${picked[0].e.title}` : ""}
                  </span>
                  {picked.length === 1
                    ? QUICK_EVENT.map((q) => (
                        <button key={q.id} type="button" title={q.hint} disabled={busy !== null} onClick={() => void quick("event", picked[0].id, q.id)} className="btn btnsm">
                          {busy === q.id ? "Making…" : q.label}
                        </button>
                      ))
                    : null}
                  {picked.length > 1 ? (
                    <>
                      <button type="button" className="btn btnsm" onClick={() => lineupOf("schedule")}>
                        Make a schedule
                      </button>
                      <button type="button" className="btn2 btnsm" onClick={() => lineupOf("list")}>
                        As a list
                      </button>
                    </>
                  ) : null}
                  <button type="button" className="btn2 btnsm" onClick={() => setPicked([])}>
                    Clear
                  </button>
                  {picked.length > holds ? (
                    <span className="text-[12px] text-amber-800">
                      A schedule holds about {holds} on this size; use a story ({SCHEDULE_ROWS.story}) or the list for more.
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </>
        ) : tab === "movies" ? (
          <>
            <div className="text-[12px] text-mutedbrown">
              {films.length ? `${films.length} showing at Silverbird, the most shown first. Tap to pick: one for its poster or showtimes, several for what's on.` : "No showtimes are in Duro! right now. They are read from Silverbird every night."}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {films.map((f) => {
                const on = pickedFilms.includes(f.slug);
                return (
                  <button
                    key={f.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPickedFilms((cur) => (on ? cur.filter((x) => x !== f.slug) : [...cur, f.slug]))}
                    style={on ? { background: "var(--a-accent-faint)" } : undefined}
                    className={`relative grid content-start gap-1.5 rounded-xl border p-2 text-left transition ${on ? "border-flame ring-2 ring-flame/40" : "border-black/10 bg-white hover:border-black/30"}`}
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-lg bg-black/[0.06]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {f.poster ? <img src={f.poster} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                    </div>
                    <div className="line-clamp-2 text-[14px] font-bold leading-snug">{f.title}</div>
                    <div className="text-[12px] text-mutedbrown">{f.cinemas.map((c) => c.name).join(", ")}</div>
                    <span className={`absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border text-[12px] font-bold ${on ? "border-flame bg-flame text-white" : "border-black/20 bg-white text-transparent"}`}>✓</span>
                  </button>
                );
              })}
            </div>
            <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-3 rounded-b-xl border-t border-black/10 bg-white/95 px-4 py-3 backdrop-blur">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Choices label="Colour" value={theme} onChange={setTheme} options={THEMES} />
                <Choices label="Size" value={format} onChange={(f) => setFormat(f as Format)} options={FORMATS} />
              </div>
              {chosenFilms.length ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold">
                    {chosenFilms.length} picked{chosenFilms.length === 1 ? `: ${chosenFilms[0].title}` : ""}
                  </span>
                  {chosenFilms.length === 1 ? (
                    <>
                      <button type="button" className="btn btnsm" onClick={() => made(filmPoster(chosenFilms[0], { theme, format }, today))}>
                        Film poster
                      </button>
                      <button type="button" className="btn btnsm" onClick={() => made(filmTimes(chosenFilms[0], { theme, format }))}>
                        Showtimes
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btnsm" onClick={() => made(filmsTogether(chosenFilms, { theme, format }, "schedule", cinemaCount))}>
                        What&apos;s on
                      </button>
                      <button type="button" className="btn2 btnsm" onClick={() => made(filmsTogether(chosenFilms, { theme, format }, "list", cinemaCount))}>
                        As a list
                      </button>
                    </>
                  )}
                  <button type="button" className="btn2 btnsm" onClick={() => setPickedFilms([])}>
                    Clear
                  </button>
                  {chosenFilms.length > holds ? <span className="text-[12px] text-amber-800">This size holds about {holds} films; use a story ({SCHEDULE_ROWS.story}) or the list for more.</span> : null}
                </div>
              ) : (
                <div className="text-[13px] text-mutedbrown">Pick one film for its poster or showtimes, or several for what&apos;s on.</div>
              )}
            </div>
          </>
        ) : (
          <>
            {place ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-[64px] w-[64px] flex-none overflow-hidden rounded-lg bg-black/[0.06]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {place.thumb ? <img src={place.thumb} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0">
                  <div className="font-bold">{place.name}</div>
                  <div className="text-[12px] text-mutedbrown">{[place.area, place.type, place.hasPhoto ? null : "no photo"].filter(Boolean).join(" · ")}</div>
                </div>
                <button type="button" className="btn2 btnsm" onClick={() => setPlace(null)}>
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-[14px]"
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  placeholder="Search a restaurant, a bar, a place…"
                />
                {placeMatches.length ? (
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {placeMatches.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="flex items-center gap-3 rounded-xl border border-black/10 bg-white p-2 text-left hover:border-black/30"
                        onClick={() => {
                          setPlace(p);
                          setPlaceQuery("");
                        }}
                      >
                        <div className="h-[52px] w-[52px] flex-none overflow-hidden rounded-lg bg-black/[0.06]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.thumb ? <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-bold">{p.name}</div>
                          <div className="truncate text-[12px] text-mutedbrown">{[p.area, p.type, p.hasPhoto ? null : "no photo"].filter(Boolean).join(" · ")}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : placeQuery.trim().length >= 2 ? (
                  <div className="text-[13px] text-mutedbrown">No place by that name.</div>
                ) : null}
              </>
            )}
            {place ? (
              <>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <Choices label="Colour" value={theme} onChange={setTheme} options={THEMES} />
                  <Choices label="Size" value={format} onChange={(f) => setFormat(f as Format)} options={FORMATS} />
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {QUICK_PLACE.map((q) => (
                    <button key={q.id} type="button" disabled={busy !== null} onClick={() => void quick("venue", place.id, q.id)} className="rounded-xl border border-black/10 bg-white p-3 text-left hover:border-black/30">
                      <div className="text-[15px] font-bold">{busy === q.id ? "Making…" : q.label}</div>
                      <div className="text-[12px] text-mutedbrown">{q.hint}</div>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </>
        )}
        {error ? <div className="text-[13px] font-semibold text-red-700">{error}</div> : null}
      </div>

      {seed.caption ? (
        <div className="mt-5">
          <CopyBox title="Caption" text={seed.caption} />
        </div>
      ) : null}

      <div id="flyer-editor" className="mt-6 scroll-mt-4 text-[13px] font-bold uppercase tracking-[0.08em] text-mutedbrown">
        {seed.n || editing ? "Change anything" : "Or make one from blank"}
      </div>
      <Editor key={seed.n} photos={photos} events={events} initial={seed.spec} />
    </>
  );
}
