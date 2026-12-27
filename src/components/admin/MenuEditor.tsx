"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fold } from "@/lib/fold";
import { clockText, daysText, parseClock, parseDays } from "@/lib/menuTiming";
import { createClient } from "@/lib/supabase/client";
import type { Area, MenuCategory, MenuItem } from "@/lib/types";
import { AdminIcon } from "./AdminIcon";
import { CsvImporter } from "./CsvImporter";
import { Field } from "./Field";
import { ImageField } from "./ImageField";
import { Pills } from "./Pills";
import { SaveBar } from "./SaveBar";
import { SearchBox } from "./TableControls";
import { useUnsaved } from "./adminLive";
import { priceKnown } from "./priceKnown";
import { Bar, Empty } from "./ui";

/** The whole of one menu, the only place in the admin a menu is edited (27 Dec 2026). */
export interface MenuScope {
  venueId: string;
  venueName: string;
  venueType: string;
  /** Where a shared menu is kept, when this branch uses another's. */
  ownerId: string;
  ownerName: string;
  /** How many places use the menu, its owner included. */
  branches: number;
  /** Days since it last changed, when that is long enough to say. */
  age: number | null;
  /** Marked "we don't know what it costs", which keeps it out of plans until a menu is saved. */
  priceUnknown: boolean;
}

const COURSES: { id: MenuCategory; label: string }[] = [
  { id: "starter", label: "Starters" },
  { id: "main", label: "Mains" },
  { id: "dessert", label: "Desserts" },
  { id: "drink", label: "Drinks" },
  { id: "activity", label: "Things to do" },
  { id: "other", label: "Extras" },
];

type Row = MenuItem & {
  /** What is in the price box, as typed: "12." is on its way to being a price. */
  _price: string;
  _new?: boolean;
  _gone?: boolean;
};

const toRow = (m: MenuItem): Row => ({ ...m, _price: Number(m.price_ghs) > 0 ? String(Number(m.price_ghs)) : "" });

/** What is saved of a row, and what decides whether it has changed. */
const fieldsOf = (r: Row) => ({
  name: r.name.trim(),
  category: r.category ?? "other",
  price_ghs: Number(r._price) || 0,
  notes: r.notes?.trim() || null,
  covers_people: Math.max(1, Number(r.covers_people) || 1),
  // Null, never 0: no limit and a limit of nobody are different claims.
  min_players: r.min_players ?? null,
  max_players: r.max_players ?? null,
  duration_minutes: r.duration_minutes ?? null,
  min_age: r.min_age ?? null,
  requires_gear: r.requires_gear?.trim() || null,
  image_url: r.image_url?.trim() || null,
  available_days: r.available_days?.length ? r.available_days : null,
  available_from_minute: r.available_from_minute ?? null,
  available_to_minute: r.available_to_minute ?? null,
  // Null is "nobody knows", and a plan for somebody who doesn't drink leaves those out.
  is_alcoholic: r.is_alcoholic ?? null,
});
const same = (a: Row, b: Row) => JSON.stringify(fieldsOf(a)) === JSON.stringify(fieldsOf(b));

/** By price within a course, as the last save had it: a row must not move while its price is being typed. */
const inOrder = (rows: Row[]) => [...rows].sort((a, b) => Number(a.price_ghs) - Number(b.price_ghs) || a.name.localeCompare(b.name));

export function MenuEditor({ scope, items }: { scope: MenuScope; items: MenuItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(() => inOrder(items.map(toRow)));
  const [course, setCourse] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [importing, setImporting] = useState(items.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  /** The menu as it was last saved, which is what a change is measured against. */
  const [before, setBefore] = useState(() => new Map(items.map((m) => [m.id, toRow(m)])));
  const isChanged = useCallback((r: Row) => Boolean(r._gone || r._new || !same(r, before.get(r.id) ?? r)), [before]);
  const changes = rows.filter(isChanged).length;
  useUnsaved(changes > 0);

  // The server's copy moved on (a save, an import). It is taken as it is, except for what is being typed here.
  const seen = useRef(items);
  const typed = useRef(isChanged);
  typed.current = isChanged;
  useEffect(() => {
    if (seen.current === items) return;
    seen.current = items;
    const now = new Map(items.map((m) => [m.id, toRow(m)]));
    setRows((cur) => {
      const mine = cur.filter((r) => r._new || (typed.current(r) && now.has(r.id)));
      if (!mine.length) return inOrder([...now.values()]);
      const held = new Set(mine.map((r) => r.id));
      return [...mine.filter((r) => r._new), ...inOrder([...now.values()]).map((r) => (held.has(r.id) ? mine.find((m) => m.id === r.id)! : r))];
    });
    setBefore(now);
  }, [items]);

  const patch = useCallback((id: string, fields: Partial<Row>) => setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...fields } : r))), []);
  const toggle = useCallback((id: string) => setOpen((o) => (o === id ? null : id)), []);

  const add = useCallback(
    (category: MenuCategory) => {
      const id = `new-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      setRows((cur) => {
        const blank = { id, venue_id: scope.ownerId, name: "", category, price_ghs: 0, notes: null, covers_people: 1, is_alcoholic: category === "drink" ? null : false, _price: "", _new: true } as Row;
        // Under the ones just added, above the rest, so a menu is typed downwards.
        const at = cur.findLastIndex((r) => r._new && r.category === category) + 1;
        return [...cur.slice(0, at), blank, ...cur.slice(at)];
      });
      requestAnimationFrame(() => box.current?.querySelector<HTMLInputElement>(`[data-row="${id}"] [data-cell="name"]`)?.focus());
    },
    [scope.ownerId]
  );

  /** Tab, Enter and the arrows go down the prices, as on a till roll; Enter on the last new dish starts another. */
  const move = useCallback(
    (from: HTMLInputElement, by: 1 | -1, r: Row, enter: boolean) => {
      const cells = [...(box.current?.querySelectorAll<HTMLInputElement>('[data-cell="price"]') ?? [])];
      const next = cells[cells.indexOf(from) + by];
      if (enter && r._new && !(next?.closest("[data-row]") as HTMLElement | null)?.dataset.row?.startsWith("new-")) return add(r.category), true;
      if (!next) return false;
      next.focus();
      next.select();
      return true;
    },
    [add]
  );

  async function save() {
    const live = rows.filter((r) => !r._gone);
    const nameless = live.find((r) => isChanged(r) && !r.name.trim() && !(r._new && !r._price));
    if (nameless) {
      setError("One of these has no name.");
      box.current?.querySelector<HTMLInputElement>(`[data-row="${nameless.id}"] [data-cell="name"]`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const db = createClient();
      const gone = rows.filter((r) => r._gone && !r._new).map((r) => r.id);
      for (let i = 0; i < gone.length; i += 100) {
        const { error } = await db.from("menu_items").delete().in("id", gone.slice(i, i + 100));
        if (error) throw error;
      }
      // A row added and left empty was never a dish.
      const fresh = live.filter((r) => r._new && r.name.trim()).map((r) => ({ venue_id: r.venue_id, ...fieldsOf(r) }));
      let added: Row[] = [];
      if (fresh.length) {
        const { data, error } = await db.from("menu_items").insert(fresh).select("*");
        if (error) throw error;
        added = ((data ?? []) as MenuItem[]).map(toRow);
        // They are on the menu from here, whatever happens next: pressing Save again must not add them twice.
        setRows((cur) => [...cur.filter((r) => !(r._new && r.name.trim())), ...added]);
        setBefore((b) => new Map([...b, ...added.map((r) => [r.id, r] as const)]));
      }
      // By id, in one statement: the only way to change many rows to different values at once.
      const changed = live.filter((r) => !r._new && isChanged(r)).map((r) => ({ id: r.id, venue_id: r.venue_id, ...fieldsOf(r) }));
      if (changed.length) {
        const { error } = await db.from("menu_items").upsert(changed, { onConflict: "id" });
        if (error) throw error;
      }
      if (scope.priceUnknown && live.some((r) => Number(r._price) > 0)) {
        const problem = await priceKnown(db, [scope.ownerId, scope.venueId]);
        if (problem) throw new Error(problem);
      }
      // What is on the screen is what was saved. The server's copy follows, and puts it in order.
      const kept = [...live.filter((r) => !r._new).map((r) => ({ ...r, price_ghs: Number(r._price) || 0 })), ...added];
      setRows(inOrder(kept));
      setBefore(new Map(kept.map((r) => [r.id, r])));
      setOpen(null);
      router.refresh();
    } catch (e) {
      setError((e as { message?: string })?.message ?? "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  /** Writes every price back as it is, which dates the menu today. */
  async function stillRight() {
    setBusy(true);
    const db = createClient();
    const { error } = await db
      .from("menu_items")
      .upsert([...before.values()].map((r) => ({ id: r.id, venue_id: r.venue_id, name: r.name, category: r.category, price_ghs: r.price_ghs })), { onConflict: "id" });
    const problem = error?.message ?? (scope.priceUnknown ? await priceKnown(db, [scope.ownerId, scope.venueId]) : null);
    setBusy(false);
    if (problem) setError(problem);
    else router.refresh();
  }

  // Ctrl S, for hands already on the keyboard.
  const latest = useRef(() => {});
  latest.current = () => {
    if (changes && !busy) void save();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        latest.current();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  const needle = fold(query.trim());
  const found = (r: Row) => r._new || !needle || fold(`${r.name} ${before.get(r.id)?.name ?? ""} ${r.notes ?? ""}`).includes(needle);
  const live = rows.filter((r) => !r._gone);
  const groups = COURSES.map((c) => ({ ...c, rows: live.filter((r) => (r.category ?? "other") === c.id && found(r)) })).filter((g) => (course === "all" ? !needle || g.rows.length : g.id === course));
  const priceless = live.filter((r) => !r._new && !(Number(r._price) > 0)).length;
  const usual: MenuCategory = scope.venueType === "activity" || scope.venueType === "outdoor" ? "activity" : "main";

  return (
    <div ref={box}>
      <Bar
        end={
          <>
            {(scope.age !== null || scope.priceUnknown) && before.size && !changes && !importing ? (
              <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => void stillRight()} title={scope.age !== null ? `Last changed ${scope.age} days ago` : undefined}>
                <AdminIcon name="check" size={15} /> Prices still right
              </button>
            ) : null}
            <button type="button" className="btn2 btnsm" aria-expanded={importing} onClick={() => setImporting((i) => !i)}>
              <AdminIcon name={importing ? "x" : "camera"} size={15} /> {importing ? "Close" : "From a photo or file"}
            </button>
            <button type="button" className="btn btnsm" onClick={() => add(course === "all" ? usual : (course as MenuCategory))}>
              <AdminIcon name="plus" size={15} /> Add a dish
            </button>
          </>
        }
      >
        {items.length > 8 ? <SearchBox value={query} onChange={setQuery} placeholder="Find a dish" /> : null}
      </Bar>

      {importing ? (
        <div className="adm-card mb-5">
          <CsvImporter areas={[] as Area[]} venues={[]} onlyVenue={{ id: scope.ownerId, name: scope.ownerName }} />
        </div>
      ) : null}

      {items.length > 8 ? (
        <div className="mb-4">
          <Pills
            options={[{ id: "all", label: "All", n: live.length }, ...COURSES.map((c) => ({ id: c.id, label: c.label, n: live.filter((r) => (r.category ?? "other") === c.id).length }))]}
            current={course}
            onPick={setCourse}
          />
        </div>
      ) : null}

      {scope.branches > 1 ? (
        <p className="mb-4 text-[14px] text-mutedbrown">
          Shared by {scope.branches} branches: a change here shows at all of them.
        </p>
      ) : null}
      {scope.priceUnknown && before.size ? (
        <div className="mb-4">
          <Empty icon="alert">Marked “price unknown”, so plans leave it out. Save a price, or press “Prices still right”.</Empty>
        </div>
      ) : null}
      {priceless ? (
        <div className="mb-4">
          <Empty icon="alert">
            {priceless === 1 ? "One dish has" : `${priceless} dishes have`} no price, so plans leave {priceless === 1 ? "it" : "them"} out.
          </Empty>
        </div>
      ) : null}

      <div className="grid gap-6">
        {groups.map((g) => (
          <section key={g.id}>
            <div className="mb-1.5 flex min-h-[34px] items-center gap-2">
              <h2 className="adm-section-title">{g.label}</h2>
              <span className="text-[14px] tabular-nums text-mutedbrown">{g.rows.length || "none"}</span>
              <button type="button" className="adm-quiet ml-auto" onClick={() => add(g.id)}>
                <AdminIcon name="plus" size={14} /> Add
              </button>
            </div>
            {g.rows.length ? (
              <div className="adm-menu">
                {g.rows.map((r) => (
                  <Line key={r.id} row={r} was={before.get(r.id)} changed={isChanged(r)} open={open === r.id} scope={scope} patch={patch} toggle={toggle} move={move} />
                ))}
              </div>
            ) : null}
          </section>
        ))}
        {!groups.length ? <Empty icon="search">Nothing on this menu matches “{query}”.</Empty> : null}
      </div>

      {changes || error ? (
        <SaveBar error={error} note={`${changes} ${changes === 1 ? "change" : "changes"} not saved`}>
          <button
            type="button"
            className="btn2 btnsm"
            disabled={busy}
            onClick={() => {
              setRows(inOrder([...before.values()]));
              setError(null);
            }}
          >
            Undo
          </button>
          <button type="button" className="btn btnsm px-7" disabled={busy || !changes} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </SaveBar>
      ) : null}
    </div>
  );
}

/** What a dish carries besides its name and price, in one line. */
function extras(r: Row, scope: MenuScope): string[] {
  const from = clockText(r.available_from_minute);
  const to = clockText(r.available_to_minute);
  return [
    scope.ownerId !== scope.venueId && r.venue_id === scope.venueId ? "This branch only" : "",
    (r.covers_people ?? 1) > 1 ? `For ${r.covers_people} people` : "",
    r.is_alcoholic && r.category === "drink" ? "Alcohol" : "",
    r.available_days?.length ? daysText(r.available_days) : "",
    from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Until ${to}` : "",
    r.min_players || r.max_players ? `${r.min_players ?? 1} to ${r.max_players ?? "any"} players` : "",
    r.duration_minutes ? `${r.duration_minutes} min` : "",
    r.min_age ? `Age ${r.min_age}+` : "",
    r.requires_gear ? `Bring ${r.requires_gear}` : "",
  ].filter(Boolean);
}

type LineProps = {
  row: Row;
  was?: Row;
  changed: boolean;
  open: boolean;
  scope: MenuScope;
  patch: (id: string, fields: Partial<Row>) => void;
  toggle: (id: string) => void;
  move: (from: HTMLInputElement, by: 1 | -1, r: Row, enter: boolean) => boolean;
};

/** One dish: its name, its note and its price to type over, and the rest behind the dots. */
const Line = memo(function Line({ row: r, was, changed, open, scope, patch, toggle, move }: LineProps) {
  const more = extras(r, scope);
  const oldPrice = was && was._price !== r._price ? was._price : null;
  return (
    <div data-row={r.id} className="adm-menu-row" data-changed={changed ? "" : undefined}>
      <div className="adm-menu-line">
        {r.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.image_url} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <input data-cell="name" className="adm-cell font-semibold" aria-label="Name" placeholder="Name" value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} />
          {more.length ? <div className="truncate px-2 pb-0.5 text-[12.5px] text-mutedbrown">{more.join(" · ")}</div> : null}
        </div>
        <input className="adm-cell hidden flex-1 lg:block" aria-label={`Note on ${r.name}`} placeholder="Note" value={r.notes ?? ""} onChange={(e) => patch(r.id, { notes: e.target.value })} />
        {/* Before the price for the keyboard, where Tab goes on to the next price, and after it on the screen. */}
        <button type="button" className="adm-icon-btn order-last" aria-expanded={open} aria-label={`More about ${r.name || "this dish"}`} onClick={() => toggle(r.id)}>
          <AdminIcon name={open ? "x" : "more"} size={18} />
        </button>
        <div className="flex shrink-0 flex-col items-end">
          <label className="adm-price" data-empty={Number(r._price) > 0 ? undefined : ""}>
            <span>GHS</span>
            <input
              data-cell="price"
              inputMode="decimal"
              aria-label={`Price of ${r.name || "this dish"}, GHS`}
              value={r._price}
              onChange={(e) => patch(r.id, { _price: e.target.value.replace(/[^\d.]/g, "") })}
              onKeyDown={(e) => {
                if (e.key === "Escape") patch(r.id, { _price: was?._price ?? "" });
                else if (e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey)) {
                  if (move(e.currentTarget, -1, r, false)) e.preventDefault();
                } else if (e.key === "Enter" || e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey && !r._new)) {
                  if (move(e.currentTarget, 1, r, e.key === "Enter")) e.preventDefault();
                }
              }}
            />
          </label>
          {oldPrice !== null ? <span className="pr-1 text-[12px] text-mutedbrown">was {oldPrice || "empty"}</span> : null}
        </div>
      </div>
      {open ? <Details row={r} scope={scope} patch={patch} /> : null}
    </div>
  );
});

/** Everything else a dish can say. Only what suits its course is asked. */
function Details({ row: r, scope, patch }: Pick<LineProps, "row" | "scope" | "patch">) {
  const set = (fields: Partial<Row>) => patch(r.id, fields);
  const number = (key: "min_players" | "max_players" | "duration_minutes" | "min_age", label: string) => (
    <Field label={label}>
      <input className="inp tabular-nums" type="number" min={0} placeholder="Any" value={r[key] ?? ""} onChange={(e) => set({ [key]: e.target.value === "" ? null : Number(e.target.value) })} />
    </Field>
  );
  return (
    <div className="adm-menu-more">
      <Field label="Course">
        <select value={r.category ?? "other"} onChange={(e) => set({ category: e.target.value as MenuCategory })}>
          {COURSES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="lg:hidden">
        <Field label="Note">
          <input className="inp" value={r.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
      <Field label="One price covers" help="How many people it is for. A plate is 1; a table game sold to two people at once is 2.">
        <input className="inp tabular-nums" type="number" min={1} max={50} value={r.covers_people ?? 1} onChange={(e) => set({ covers_people: Math.max(1, Number(e.target.value) || 1) })} />
      </Field>
      {r.category === "drink" ? (
        <Field label="Alcohol" help="Somebody who doesn't drink is only ever given what says No.">
          <select value={r.is_alcoholic === true ? "yes" : r.is_alcoholic === false ? "no" : ""} onChange={(e) => set({ is_alcoholic: e.target.value === "" ? null : e.target.value === "yes" })}>
            <option value="">Not known</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
      ) : null}
      <When row={r} set={set} />
      {r.category === "activity" ? (
        <>
          {number("min_players", "Fewest players")}
          {number("max_players", "Most players")}
          {number("duration_minutes", "Minutes")}
          {number("min_age", "Youngest age")}
          <Field label="Must bring">
            <input className="inp" placeholder="Socks" value={r.requires_gear ?? ""} onChange={(e) => set({ requires_gear: e.target.value })} />
          </Field>
        </>
      ) : null}
      {r._new && scope.ownerId !== scope.venueId ? (
        <Field label="Served at">
          <select value={r.venue_id} onChange={(e) => set({ venue_id: e.target.value })}>
            <option value={scope.ownerId}>All {scope.branches} branches</option>
            <option value={scope.venueId}>{scope.venueName} only</option>
          </select>
        </Field>
      ) : null}
      <div className="sm:col-span-2 lg:col-span-4">
        <ImageField label="Picture" value={r.image_url ?? ""} onChange={(image_url) => set({ image_url })} folder="menu" />
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <button type="button" className="btn2 btnsm !text-staletext" onClick={() => set({ _gone: true })}>
          Take it off the menu
        </button>
      </div>
    </div>
  );
}

/**
 * When the price applies: some days, some hours, or both. A weekday and a
 * weekend pass are two rows with the same name, each with its own days. Only
 * what can be read is kept, so a slip shows in red rather than saving as
 * "always".
 */
function When({ row: r, set }: { row: Row; set: (fields: Partial<Row>) => void }) {
  const [days, setDays] = useState(daysText(r.available_days));
  const [from, setFrom] = useState(clockText(r.available_from_minute));
  const [to, setTo] = useState(clockText(r.available_to_minute));
  const bad = {
    days: days.trim() !== "" && parseDays(days) === null,
    from: from.trim() !== "" && parseClock(from) === null,
    to: to.trim() !== "" && parseClock(to) === null,
  };
  const clock = (text: string, key: "available_from_minute" | "available_to_minute") => {
    const at = text.trim() ? parseClock(text) : null;
    if (!text.trim() || at !== null) set({ [key]: at });
  };
  return (
    <>
      <Field label="Days" help="Like weekends, Mon-Thu, or Fri;Sat. Empty is every day.">
        <input
          className={`inp ${bad.days ? "!border-staletext" : ""}`}
          aria-invalid={bad.days}
          placeholder="Every day"
          value={days}
          onChange={(e) => {
            setDays(e.target.value);
            const read = e.target.value.trim() ? parseDays(e.target.value) : [];
            if (read) set({ available_days: read.length ? read : null });
          }}
        />
      </Field>
      <Field label="From">
        <input className={`inp ${bad.from ? "!border-staletext" : ""}`} aria-invalid={bad.from} placeholder="16:00" value={from} onChange={(e) => (setFrom(e.target.value), clock(e.target.value, "available_from_minute"))} />
      </Field>
      <Field label="Until">
        <input className={`inp ${bad.to ? "!border-staletext" : ""}`} aria-invalid={bad.to} placeholder="22:00" value={to} onChange={(e) => (setTo(e.target.value), clock(e.target.value, "available_to_minute"))} />
      </Field>
    </>
  );
}
