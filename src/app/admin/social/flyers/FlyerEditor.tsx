"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { CopyBox } from "@/components/admin/CopyBox";
import { Field, FieldGroup } from "@/components/admin/Field";
import { FindBox, Found } from "@/components/admin/FindBox";
import { FlyerImage } from "@/components/admin/FlyerImage";
import { LookBar } from "@/components/admin/FlyerLook";
import { Seg } from "@/components/admin/Pills";
import { Bar } from "@/components/admin/ui";
import type { FilmChoice } from "@/lib/filmFlyers";
import { flyerParam } from "@/lib/flyerLink";
import { ASPECT, type Look } from "@/lib/flyerLook";
import { foldIncludes } from "@/lib/fold";
import { captionOfLines, shortDate } from "@/lib/lineupText";
import { MOST_LINES, blankLine, daysLabel, draftOf, lineOf, moved, specOf, withLine, type EventChoice, type FlyerDraft, type Line, type PhotoChoice, type Section } from "./flyerChoices";
import { allPlaces } from "./flyerPlaces";

/**
 * The flyer, and everything on it (owner, 15 Nov 2026; on a step of its own
 * since 27 Dec 2026). It is held as one spec and drawn by /api/flyer, so the
 * picture here is the picture that is saved.
 */
export function FlyerEditor({ start, words, events, films, today, onBack, onChange }: {
  start: Record<string, unknown>;
  /** The caption it came with. A lineup's is read off its lines instead. */
  words: string | null;
  events: EventChoice[];
  films: FilmChoice[];
  today: string;
  onBack: () => void;
  /** How it stands, to be kept in the address: a reload or the Back button then loses nothing. */
  onChange: (param: string, look: Look) => void;
}) {
  const [d, setD] = useState<FlyerDraft>(() => draftOf(start));
  const set = (patch: Partial<FlyerDraft>) => setD((cur) => ({ ...cur, ...patch }));
  const param = useMemo(() => flyerParam(specOf(d)), [d]);

  // Drawn once the typing stops, not once a letter.
  const [shown, setShown] = useState(param);
  const tell = useRef(onChange);
  tell.current = onChange;
  useEffect(() => {
    if (param === shown) return;
    const t = setTimeout(() => {
      setShown(param);
      tell.current(param, { theme: d.theme, format: d.format });
    }, 500);
    return () => clearTimeout(t);
  }, [param, shown, d.theme, d.format]);

  // What the picture had no room for, and how it was laid out then: the drawing says so itself.
  const [off, setOff] = useState({ lines: 0, layout: d.layout, format: d.format });

  const lineup = d.layout === "schedule" || d.layout === "list";
  const lines = d.sections.flatMap((s) => s.rows).filter((r) => r.title.trim());
  const caption = words ?? (lineup && lines.length ? captionOfLines([d.title, d.title2].filter(Boolean).join(" "), d.eyebrow, lines) : null);
  const long = d.layout === "text" ? 50 : 30;

  return (
    <>
      <Bar end={<LookBar look={d} onChange={set} />}>
        <button type="button" className="adm-back !m-0" onClick={onBack}>
          <AdminIcon name="back" size={16} /> Choose something else
        </button>
      </Bar>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] xl:gap-8">
        <div className="md:sticky md:top-6 md:self-start">
          <FlyerImage src={`/api/flyer?d=${shown}`} name={`duro-${d.layout}-${today}.png`} alt="The flyer" aspect={ASPECT[d.format]} wide onDrawn={(n) => setOff({ lines: n, layout: d.layout, format: d.format })} />
        </div>
        <div className="min-w-0">
          {caption ? <CopyBox title="Caption" text={caption} short /> : null}
          <div className={caption ? "mt-6" : ""}>
            <FieldGroup
              title="Words"
              end={
                lineup ? (
                  <Seg
                    label="How it is laid out"
                    options={[
                      { id: "schedule", label: "Schedule" },
                      { id: "list", label: "List" },
                    ]}
                    current={d.layout}
                    onPick={(id) => set({ layout: id === "list" ? "list" : "schedule" })}
                  />
                ) : undefined
              }
            >
              {d.layout === "photo" ? (
                <>
                  <Field label="Photo" wide>
                    <PhotoBox value={d.photo} events={events} films={films} onChange={(photo, name) => set({ photo, ...(d.title.trim() || !name ? {} : { title: name.slice(0, 70) }) })} />
                  </Field>
                  <Field label="Title" wide>
                    <input className="inp" maxLength={70} value={d.title} onChange={(e) => set({ title: e.target.value })} />
                  </Field>
                  <Field label="Above the title">
                    <input className="inp" maxLength={60} placeholder="Gerry's, Osu" value={d.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} />
                  </Field>
                  <Field label="Under the title">
                    <input className="inp" maxLength={90} placeholder="Bring a friend: the beads are on us" value={d.sub} onChange={(e) => set({ sub: e.target.value })} />
                  </Field>
                  <Field label="Date" help="A day and a date, like Saturday 19 Dec, 8pm, becomes a round sticker with the time beside the price. Other words are shown as they are.">
                    <input className="inp" maxLength={50} placeholder="Saturday 19 Dec, 8pm" value={d.badge} onChange={(e) => set({ badge: e.target.value })} />
                  </Field>
                  <Field label="Price">
                    <input className="inp" maxLength={50} placeholder="GHS 50 a person" value={d.chip} onChange={(e) => set({ chip: e.target.value })} />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Title" help={d.layout === "text" ? "A date, like 19 Dec., is drawn as a calendar page." : undefined}>
                    <input className="inp" maxLength={long} value={d.title} onChange={(e) => set({ title: e.target.value })} />
                  </Field>
                  <Field label="Its second colour">
                    <input className="inp" maxLength={long} value={d.title2} onChange={(e) => set({ title2: e.target.value })} />
                  </Field>
                  {d.layout === "text" ? (
                    <Field label="Under the title" wide>
                      <textarea className="inp min-h-[96px]" maxLength={240} value={d.body} onChange={(e) => set({ body: e.target.value })} />
                    </Field>
                  ) : null}
                  <Field label="Above the title">
                    <input className="inp" maxLength={60} placeholder="December 2026" value={d.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} />
                  </Field>
                </>
              )}
              <Field label="On the button">
                <input className="inp" maxLength={50} value={d.cta} onChange={(e) => set({ cta: e.target.value })} />
              </Field>
            </FieldGroup>
            {lineup ? (
              <Lines
                d={d}
                events={events}
                today={today}
                onChange={(sections) => set({ sections })}
                note={
                  off.lines ? (
                    <p className="rounded-[10px] px-3 py-2 text-[13.5px]" style={{ background: "var(--a-warn-bg)", color: "var(--a-warn)" }} role="status">
                      {off.lines === 1 ? "The last line isn’t" : `The last ${off.lines} lines aren’t`} on the picture: there is no room.{" "}
                      {off.format !== "story" ? `Make it a story, or ${off.layout === "list" ? "take some off" : "a list"}.` : off.layout === "list" ? "Take some off." : "Make it a list."}
                    </p>
                  ) : null
                }
              />
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

/** What is on it, a line each: dates, or a menu's dishes, or a film's times. Press one to change its words. */
function Lines({ d, events, today, onChange, note }: { d: FlyerDraft; events: EventChoice[]; today: string; onChange: (sections: Section[]) => void; note: ReactNode }) {
  // Which one is open: its section and its place in it.
  const [open, setOpen] = useState<string | null>(null);
  const { sections } = d;
  const total = sections.reduce((n, s) => n + s.rows.length, 0);
  const full = total >= MOST_LINES;
  // A schedule has the month on every date, so its headings aren't drawn.
  const headed = d.layout === "list" && (sections.length > 1 || Boolean(sections[0]?.heading));

  const change = (next: Section[]) => {
    setOpen(null);
    onChange(next);
  };
  const setLine = (si: number, ri: number, patch: Partial<Line>) => onChange(sections.map((s, i) => (i === si ? { ...s, rows: s.rows.map((r, j) => (j === ri ? { ...r, ...patch } : r)) } : s)));

  return (
    <FieldGroup title="What’s on it">
      <div className="grid grid-cols-1 gap-4 md:col-span-2">
        {note}
        <FindBox
          rows={events}
          match={(e, typed) => foldIncludes(`${e.title} ${e.venue ?? ""} ${e.area ?? ""}`, typed)}
          line={(e) => ({ key: e.on[0].id, name: e.title, more: [daysLabel(e.on[0].date, e.run ? e.on[e.on.length - 1].date : e.on[0].date), e.venue ?? e.area, e.price].filter(Boolean).join(" · ") })}
          onPick={(e) => change(withLine(sections, lineOf(e), today))}
          label="Add an event"
          placeholder={full ? `${MOST_LINES} is the most a picture holds` : "Add an event: type its name, or the place"}
          none="Nothing by that name in the next 60 days."
          least={2}
          disabled={full}
        />
        {sections.map((s, si) => (
          <div key={si}>
            {headed ? (
              <div className="mb-2 flex gap-2">
                <input className="inp min-w-0 flex-1 font-semibold" aria-label="Heading" placeholder="Heading, like December" maxLength={20} value={s.heading} onChange={(e) => onChange(sections.map((x, i) => (i === si ? { ...x, heading: e.target.value } : x)))} />
                {sections.length > 1 ? (
                  <button type="button" className="adm-quiet !h-[38px]" onClick={() => change(sections.filter((_, i) => i !== si))}>
                    Take off
                  </button>
                ) : null}
              </div>
            ) : null}
            {s.rows.length ? (
              <div className="adm-list">
                {s.rows.map((r, ri) =>
                  open === `${si}-${ri}` ? (
                    <div key={ri} className="adm-line grid grid-cols-2 gap-x-3 gap-y-3 p-3.5">
                      <div className="col-span-2">
                        <Field label="Name">
                          <input className="inp" autoFocus maxLength={60} value={r.title} onChange={(e) => setLine(si, ri, { title: e.target.value })} />
                        </Field>
                      </div>
                      <Field label={d.layout === "list" ? "Date or price" : "Date"}>
                        <input className="inp" maxLength={16} placeholder="20 Nov" value={r.date} onChange={(e) => setLine(si, ri, { date: e.target.value })} />
                      </Field>
                      <Field label="Day">
                        <input className="inp" maxLength={12} placeholder="Fri" value={r.day} onChange={(e) => setLine(si, ri, { day: e.target.value })} />
                      </Field>
                      <div className="col-span-2">
                        <Field label="Under the name">
                          <input className="inp" maxLength={80} placeholder="Where · price" value={r.sub} onChange={(e) => setLine(si, ri, { sub: e.target.value })} />
                        </Field>
                      </div>
                      <div className="col-span-2 flex justify-end gap-2">
                        <button type="button" className="btn2 btnsm !text-staletext" onClick={() => change(sections.map((x, i) => (i === si ? { ...x, rows: x.rows.filter((_, j) => j !== ri) } : x)))}>
                          Take off
                        </button>
                        <button type="button" className="btn btnsm" onClick={() => setOpen(null)}>
                          Done
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={ri} className="adm-line flex items-center gap-1 pr-2 hover:bg-[var(--a-sunken)]">
                      <button type="button" className="flex min-w-0 flex-1 items-baseline gap-3 py-2.5 pl-3.5 text-left" onClick={() => setOpen(`${si}-${ri}`)}>
                        <span className="w-[78px] shrink-0 text-[13px] font-semibold text-flame">{r.date || "–"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{r.title || "No name yet"}</span>
                          {r.day || r.sub ? <span className="block truncate text-[12.5px] text-mutedbrown">{[r.day, r.sub].filter(Boolean).join(" · ")}</span> : null}
                        </span>
                      </button>
                      <button type="button" className="adm-icon-btn" aria-label={`Move ${r.title || "this line"} up`} disabled={!ri && !si} onClick={() => change(moved(sections, si, ri, -1))}>
                        <AdminIcon name="down" size={16} className="rotate-180" />
                      </button>
                      <button type="button" className="adm-icon-btn" aria-label={`Move ${r.title || "this line"} down`} disabled={ri === s.rows.length - 1 && si === sections.length - 1} onClick={() => change(moved(sections, si, ri, 1))}>
                        <AdminIcon name="down" size={16} />
                      </button>
                    </div>
                  )
                )}
              </div>
            ) : null}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn2 btnsm"
            disabled={full}
            onClick={() => {
              const last = sections.length - 1;
              onChange(sections.map((s, i) => (i === last ? { ...s, rows: [...s.rows, blankLine()] } : s)));
              setOpen(`${last}-${sections[last].rows.length}`);
            }}
          >
            <AdminIcon name="plus" size={15} /> Line by hand
          </button>
          {d.layout === "list" && sections.length < 4 ? (
            <button type="button" className="btn2 btnsm" onClick={() => change([...sections, { heading: "", rows: [] }])}>
              <AdminIcon name="plus" size={15} /> Heading
            </button>
          ) : null}
        </div>
      </div>
    </FieldGroup>
  );
}

/** Its photo, by whose it is: an event's, a film's or a place's. Only what Duro! has can be on a flyer. */
function PhotoBox({ value, events, films, onChange }: { value: FlyerDraft["photo"]; events: EventChoice[]; films: FilmChoice[]; onChange: (photo: FlyerDraft["photo"], name?: string) => void }) {
  const [changing, setChanging] = useState(false);
  const [places, setPlaces] = useState<PhotoChoice[] | null>(null);
  const [name, setName] = useState<string | null>(null);
  const ours = useMemo<PhotoChoice[]>(
    () => [
      ...events.filter((e) => e.thumb).map((e) => ({ kind: "event" as const, id: e.on[0].id, name: e.title, more: `Event · ${shortDate(e.on[0].date)}` })),
      ...films.filter((f) => f.poster).map((f) => ({ kind: "film" as const, id: f.showings[0].id, name: f.title, more: "Film" })),
    ],
    [events, films]
  );
  if (value && !changing) {
    // One it came with, from a link: named if it is an event or a film still on.
    const whose =
      name ??
      (value.kind === "event" ? events.find((e) => e.on.some((o) => o.id === value.id))?.title : value.kind === "film" ? films.find((f) => f.showings.some((s) => s.id === value.id))?.title : null) ??
      (value.kind === "venue" ? "The place's own" : "The one it has");
    return <Found label="Photo" name={whose} onChange={() => setChanging(true)} onClear={() => onChange(null)} />;
  }
  return (
    <FindBox
      rows={places ? [...ours, ...places] : ours}
      onOpen={() =>
        void allPlaces().then(
          (all) => setPlaces(all.filter((p) => p.thumb).map((p) => ({ kind: "venue", id: p.id, name: p.name, more: ["Place", p.area].filter(Boolean).join(" · ") }))),
          () => setPlaces([])
        )
      }
      match={(p, typed) => foldIncludes(`${p.name} ${p.more}`, typed)}
      line={(p) => ({ key: `${p.kind}-${p.id}`, name: p.name, more: p.more })}
      onPick={(p) => {
        setChanging(false);
        setName(p.name);
        onChange({ kind: p.kind, id: p.id }, p.name);
      }}
      onLeave={() => setChanging(false)}
      label="Photo"
      placeholder="Type an event, a film or a place"
      none={places ? "Nothing by that name with a photo." : "Looking…"}
      least={2}
      start={changing}
    />
  );
}
