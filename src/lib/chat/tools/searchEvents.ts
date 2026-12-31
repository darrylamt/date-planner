import { z } from "zod";
import { fetchAllRows } from "../../fetchAll";
import { DAY_NAMES, describeSchedule } from "../../schedules";
import { weekdayOf } from "../../hours";
import type { Audience, ChatList, ChatListRow, EventRow, VenueSchedule } from "../../types";
import type { ChatTool } from "./types";
import { isActivity } from "../../eventKind";
import { compact, fold } from "../../fold";
import { tidyName } from "../../tidyName";
import { dayLabel, makeList, withoutDoubles } from "../eventList";
import { areaAsked, keywordHits, keywordPatterns, noteMiss, NOTED } from "./shared";

/**
 * What's on.
 *
 * Durobot could see a venue's weekly nights one venue at a time, through
 * get_venue, and could not see dated events at all. With nearly four hundred
 * on the calendar, "what's happening this weekend" and "anything for
 * Halloween" were answered "we have nothing recorded", which was false and
 * sounded like an empty app. This reads the same events the planner builds
 * evenings around, and the weekly nights beside them.
 *
 * Grouped by title and venue, because the calendar repeats itself: bowling
 * is listed every day, and fourteen rows of it would crowd out the one
 * Halloween party somebody actually asked about. One-off nights come first,
 * the things that run most days last.
 *
 * Events and activities come back in separate lists (owner, 9 Dec 2026: "a
 * painting class would be an activity, a rave or food festival or party or
 * dj set is an event"; eventKind.ts), so a pottery class is never offered as
 * an event.
 *
 * Every match also goes to the app, as a list by day (owner, 31 Dec 2026;
 * eventList.ts). `show` says which of the two is the answer. For "what's on"
 * it is the list, and the model writes one line over it; for "somewhere good
 * for New Year's Eve" it is the few the model names, with the list behind a
 * button.
 */
/** How many the model reads when it is choosing a few. */
const LIMIT = 12;
const MAX_LIMIT = 20;
/** And when the list is the answer: all of them, briefly, so that "which is the cheapest?" is asked of them all. */
const LIST_LIMIT = 80;
/** Long enough for "this month" or "Halloween" asked a few weeks out. */
const MAX_SPAN_DAYS = 31;
/** How far ahead repeats are counted, to tell a one-off from a daily activity. */
const REPEAT_HORIZON_DAYS = 60;
/** Words that would match half the calendar and narrow nothing. */
const STOP = new Set(["night", "nights", "event", "events", "thing", "things", "something", "the", "and", "for", "with", "show", "day", "days", "this", "weekend", "tonight", "today", "accra"]);
/** What a class is listed as. Those two words alone found 17 of the 30 or so on file, and none of the clay or canvas ones (31 Dec 2026). */
const CLASSES = ["workshop", "class", "masterclass", "lesson", "studio", "painting", "sketch", "clay", "pottery", "ceramic", "weaving", "collage"];
/** How listings name the same thing. "Trick or Trivia" is a Halloween night that never says so. */
const ALSO: Record<string, string[]> = {
  class: CLASSES,
  classes: CLASSES,
  workshop: CLASSES,
  workshops: CLASSES,
  halloween: ["trick or", "spook", "costume", "horror", "haunt"],
  music: ["band", "jazz", "afrobeat", "dj", "gig"],
  kids: ["kid", "children", "family"],
  children: ["kid", "family"],
  family: ["kid", "children"],
  party: ["rave", "dj", "dance"],
};

/**
 * New Year, asked for by name. As words to look for it found four of that
 * night's nine parties, the ones that say so, and Durobot then called one of
 * them the only one with a price (31 Dec 2026). The day is what is meant.
 */
const NEW_YEAR = /\bnew\s?year(?:s['\u2019]|['\u2019]?s)?(?:\s+(?:eve|day))?\b|\bnye\b/gi;

const argsSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  // No minimum: a model asking for "everything on" sends an empty string, and refusing it lost the answer.
  query: z.string().max(60).optional(),
  areas: z.array(z.string()).max(6).optional(),
  max_cost_ghs: z.number().nonnegative().optional(),
  type: z.enum(["events", "activities", "both"]).optional(),
  show: z.enum(["list", "picks"]).optional(),
  // Capped below. Refusing a big number here only cost a second search for the same thing.
  limit: z.number().int().min(1).optional(),
});

export type SearchEventsArgs = z.infer<typeof argsSchema>;

type Row = Pick<
  EventRow,
  | "id"
  | "title"
  | "venue_id"
  | "area_id"
  | "event_date"
  | "start_time"
  | "cost_ghs"
  | "category"
  | "description"
  | "audience"
  | "vibe_tags"
  | "booking_url"
  | "source_url"
  | "organiser_name"
  | "image_url"
  | "is_active"
> & { is_activity?: boolean | null };
type Place = { id: string; name: string; area_id: string | null; image_url: string | null };

/** The list each search made, beside its result rather than in it: the app draws it and the model never reads it, as with a plan (planFrom). */
const lists = new WeakMap<object, ChatList>();

/** The list that goes with a result of this tool, or null for any other result. */
export function listFrom(result: unknown): ChatList | null {
  return typeof result === "object" && result !== null ? (lists.get(result) ?? null) : null;
}

export const searchEvents: ChatTool<SearchEventsArgs> = {
  name: "search_events",
  description:
    "What's on between two dates, in two lists. `events`: nights of their own (raves, parties, gigs, DJ sets, " +
    "festivals, plays, club nights, Halloween nights). `activities`: things to go and do, most bookable on many " +
    "days (classes, workshops, pottery, painting, go-karting, yoga, padel, tours). Plus venues' weekly nights " +
    "(karaoke, trivia, live bands). With show 'list' the app shows every match under your reply, by day, however " +
    "many there are. Use type 'events' for 'what's on', 'events', 'parties', 'anything tonight'; " +
    "'activities' for 'something to do', 'a class', 'fun things to try'. Call an activity an activity or a thing " +
    "to do, never an event. Only what somebody has listed with Duro is here: an empty result means none recorded, " +
    "not that nothing is on.",
  parameters: {
    type: "object",
    properties: {
      from: { type: "string", description: "First day, yyyy-mm-dd. Defaults to today." },
      to: {
        type: "string",
        description: `Last day, yyyy-mm-dd, at most ${MAX_SPAN_DAYS} days after from. Defaults to a week. "This weekend" is Friday to Sunday; "tonight" is from and to both today.`,
      },
      query: {
        type: "string",
        description: "One or two words for the kind of thing, e.g. halloween, karaoke, jazz, padel, painting, run. Omit for everything on.",
      },
      areas: {
        type: "array",
        items: { type: "string" },
        description: "Neighbourhoods, e.g. Osu, Labone, or a town, e.g. Kumasi. Omit for everywhere.",
      },
      max_cost_ghs: { type: "number", description: "Most a ticket may cost per person, in cedis." },
      type: {
        type: "string",
        enum: ["events", "activities", "both"],
        description: "events (nights of their own), activities (classes, sessions, things to do) or both.",
      },
      show: {
        type: "string",
        enum: ["list", "picks"],
        description:
          "list: they asked what is on, or for events, parties or things to do on a night, a weekend or some dates, or for more of them. " +
          "The app lists every match, so your reply is one short sentence. " +
          "picks: they want a suggestion, or asked about one event, and you name the one to three that fit.",
      },
      limit: { type: "integer", description: `For picks: how many to return, up to ${MAX_LIMIT}. Defaults to ${LIMIT}.` },
    },
    required: ["type", "show"],
    additionalProperties: false,
  },
  parse: (raw) => argsSchema.parse(raw),

  async run(given, ctx) {
    let args = given;
    let from = args.from && args.from > ctx.today ? args.from : ctx.today;
    let to = args.to && args.to >= from ? args.to : addDays(from, 6);
    if (to > addDays(from, MAX_SPAN_DAYS)) to = addDays(from, MAX_SPAN_DAYS);
    if (args.query && args.query.search(NEW_YEAR) >= 0) {
      const days = daysBetween(from, to).filter((d) => d.endsWith("-12-31") || d.endsWith("-01-01"));
      if (days.length) {
        [from, to] = [days[0], days[days.length - 1]];
        args = { ...args, query: args.query.replace(NEW_YEAR, " ").trim() || undefined, show: args.show ?? "picks" };
      }
    }

    const [rows, fixtures, areas] = await Promise.all([
      fetchAllRows<Row>((a, b) =>
        ctx.catalog
          .from("events")
          // Every column, so is_activity (0122) arrives once it exists without failing before it does.
          .select("*")
          .eq("is_active", true)
          .gte("event_date", ctx.today)
          .lte("event_date", addDays(ctx.today, REPEAT_HORIZON_DAYS))
          .order("event_date")
          .range(a, b)
      ),
      ctx.catalog.from("venue_schedules").select("*").eq("is_active", true),
      ctx.catalog.from("areas").select("id,name,city"),
    ]);

    const areaById = new Map(((areas.data ?? []) as { id: string; name: string; city: string | null }[]).map((a) => [a.id, a]));
    const weekly = (fixtures.data ?? []) as VenueSchedule[];

    // Names for the venues involved. Anon reads see only live venues, so a
    // fixture at a venue that is off is dropped, as the venue itself would be.
    const ids = [...new Set([...rows.map((r) => r.venue_id), ...weekly.map((f) => f.venue_id)].filter(Boolean))] as string[];
    const { data: venueRows } = ids.length
      ? await ctx.catalog.from("venues").select("id,name,area_id,image_url").eq("is_active", true).in("id", ids)
      : { data: [] };
    const venues = new Map(((venueRows ?? []) as Place[]).map((v) => [v.id, v]));

    const words = keywordPatterns(args.query, STOP, ALSO);
    const hits = (...text: (string | null | undefined)[]) =>
      words.length ? keywordHits(words, text.filter(Boolean).join(" ")) : 1;
    const wantedAreas = (args.areas ?? []).map((a) => a.trim()).filter(Boolean);
    /** In one of the areas asked for, or in the town: "events in Kumasi" is every area of it. */
    const inArea = (areaId: string | null | undefined) => {
      if (!wantedAreas.length) return true;
      const area = areaId ? areaById.get(areaId) : undefined;
      return areaAsked(area?.name, wantedAreas) || wantedAreas.some((w) => fold(w) === fold(area?.city || "Accra"));
    };
    /** Outside Accra the town is said too: few people know that Ejisu is by Kumasi. */
    const townOf = (areaId: string | null | undefined) => {
      const city = areaId ? areaById.get(areaId)?.city : null;
      return city && city !== "Accra" ? city : null;
    };

    // How often each thing recurs, across the whole horizon, not just the dates asked.
    const keyOf = (r: Row) => `${r.title.trim().toLowerCase()}|${r.venue_id ?? ""}`;
    const repeats = new Map<string, number>();
    for (const r of rows) repeats.set(keyOf(r), (repeats.get(keyOf(r)) ?? 0) + 1);
    // On most days is judged by the next fortnight. Something every Saturday has eight dates in two months and is not on most days.
    const fortnight = new Map<string, Set<string>>();
    for (const r of rows) if (r.event_date < addDays(ctx.today, 14)) fortnight.set(keyOf(r), (fortnight.get(keyOf(r)) ?? new Set()).add(r.event_date));
    const daily = (key: string) => (fortnight.get(key)?.size ?? 0) >= 7;

    const show = args.show ?? (args.query ? "picks" : "list");
    const want = args.type ?? (show === "list" ? "events" : "both");
    const asked = rows.filter((r) => r.event_date >= from && r.event_date <= to);
    const groups = new Map<string, { rows: Row[]; score: number; activity: boolean }>();
    for (const r of [...withoutDoubles(asked.filter((x) => !isActivity(x))), ...asked.filter((x) => isActivity(x))]) {
      const activity = isActivity(r);
      if ((want === "events" && activity) || (want === "activities" && !activity)) continue;
      if (args.max_cost_ghs != null && Number(r.cost_ghs ?? 0) > args.max_cost_ghs) continue;
      const venue = r.venue_id ? venues.get(r.venue_id) : undefined;
      if (!inArea(r.area_id ?? venue?.area_id)) continue;
      const score = hits(r.title, r.description, r.category, r.organiser_name, venue?.name, ...(r.vibe_tags ?? []));
      if (!score) continue;
      const g = groups.get(keyOf(r)) ?? { rows: [], score, activity };
      g.rows.push(r);
      groups.set(keyOf(r), g);
    }

    const rank = (key: string) => ((repeats.get(key) ?? 1) <= 1 ? 0 : daily(key) ? 2 : 1);
    const cap = Math.min(MAX_LIMIT, args.limit ?? LIMIT);
    const sorted = [...groups.entries()].sort(
        ([ka, a], [kb, b]) =>
          b.score - a.score ||
          rank(ka) - rank(kb) ||
          a.rows[0].event_date.localeCompare(b.rows[0].event_date) ||
          String(a.rows[0].start_time).localeCompare(String(b.rows[0].start_time))
    );
    const shape = ([key, g]: [string, { rows: Row[] }]) => {
        const r = g.rows[0];
        const venue = r.venue_id ? venues.get(r.venue_id) : undefined;
        const dates = [...new Set(g.rows.map((x) => dayLabel(x.event_date)))];
        const who = only(r.audience);
        return {
          title: r.title,
          venue: venue?.name ?? r.organiser_name ?? null,
          venue_id: venue?.id ?? null,
          area: (r.area_id && [...new Set([areaById.get(r.area_id)?.name, townOf(r.area_id)])].filter(Boolean).join(", ")) || null,
          dates: dates.length > 4 ? [...dates.slice(0, 4), `and ${dates.length - 4} more`] : dates,
          starts: r.start_time ? r.start_time.slice(0, 5) : null,
          price: priceOf(r.cost_ghs),
          runs: ["one date only", "on set days", "most days"][rank(key)],
          ...(who ? { who } : {}),
          about: r.description ? r.description.replace(/\s+/g, " ").trim().slice(0, 140) : null,
          book_via: r.booking_url ? hostOf(r.booking_url) : null,
          // The link itself, so "give me the booking link" gets one (owner, 5 Nov 2026).
          book_url: r.booking_url || r.source_url || null,
        };
      };
    // Both lists: events first and in full; activities, which crowd, a few fewer.
    const listed = sorted.filter(([, g]) => !g.activity).slice(0, cap).map(shape);
    const doing = sorted.filter(([, g]) => g.activity).slice(0, want === "both" ? Math.min(cap, 8) : cap).map(shape);

    // Weekly nights that fall on one of the days asked.
    const days = new Set<number>();
    for (let d = from; d <= to && days.size < 7; d = addDays(d, 1)) {
      const w = weekdayOf(d);
      if (w != null) days.add(w);
    }
    const regular = weekly
      .filter((f) => days.has(f.weekday) && venues.has(f.venue_id))
      .filter((f) => inArea(venues.get(f.venue_id)!.area_id))
      .filter((f) => hits(f.title, f.notes, venues.get(f.venue_id)!.name) > 0);
    const nightOf = (f: VenueSchedule) => ({
      venue: venues.get(f.venue_id)!.name,
      venue_id: f.venue_id,
      area: areaById.get(venues.get(f.venue_id)!.area_id ?? "")?.name ?? null,
      night: describeSchedule(f),
    });
    const nights = regular.map(nightOf);

    const totalEvents = [...groups.values()].filter((g) => !g.activity).length;
    const totalActivities = groups.size - totalEvents;
    if (!listed.length && !doing.length && !nights.length) {
      const noted = args.query ? await noteMiss(ctx.admin, "event", args.query, (args as { areas?: string[] }).areas?.[0]) : false;
      return {
        from,
        to,
        events: [],
        activities: [],
        weekly_nights: [],
        note:
          `Nothing listed ${args.query ? `matching "${args.query}" ` : ""}between ${from} and ${to}. ` +
          "That means nobody has told Duro about one, not that nothing is on in Accra; say it that way." +
          (noted ? NOTED : ""),
      };
    }

    // The same matches as the app lists them: a row for each day a night is on, and each thing to do once.
    const placed = (venueId: string | null, areaId: string | null, organiser?: string | null) => {
      const venue = venueId ? venues.get(venueId) : undefined;
      const name = venue ? tidyName(venue.name) : organiser?.trim() || null;
      const at = areaId ?? venue?.area_id ?? null;
      const area = townOf(at) ?? (at && areaById.get(at)?.name) ?? null;
      // "Honeysuckle - Osu" says where it is already.
      return [name, area && !compact(name).includes(compact(area)) ? area : null].filter(Boolean).join(", ") || null;
    };
    const rowOf = (r: Row): ChatListRow => ({
      id: r.id,
      title: tidyName(r.title),
      date: r.event_date,
      start: r.start_time ? r.start_time.slice(0, 5) : null,
      where: placed(r.venue_id, r.area_id, r.organiser_name),
      price: r.cost_ghs == null ? null : Number(r.cost_ghs),
      image: r.image_url || (r.venue_id && venues.get(r.venue_id)?.image_url) || null,
      ...(only(r.audience) ? { who: capital(only(r.audience)!) } : {}),
    });
    const all = [...groups.entries()];
    const toDo = all
      .filter(([, g]) => g.activity)
      .map(([key, g]) => ({ ...rowOf(g.rows[0]), note: daily(key) ? "Most days" : `${g.rows.length > 1 ? "From " : ""}${dayLabel(g.rows[0].event_date)}` }));
    /*
     * A weekly night is listed on the first of its days that the place has
     * nothing dated on. A party there that evening is in its place, or is the
     * same karaoke listed again with a date.
     */
    const taken = new Set(rows.filter((r) => r.venue_id && !isActivity(r)).map((r) => `${r.venue_id}|${r.event_date}`));
    const weeklyRows = (want === "activities" ? [] : regular).flatMap((f): { f: VenueSchedule; row: ChatListRow }[] => {
      if (args.max_cost_ghs != null && Number(f.cover_ghs ?? 0) > args.max_cost_ghs) return [];
      let day = from;
      while (day <= to && (weekdayOf(day) !== f.weekday || taken.has(`${f.venue_id}|${day}`))) day = addDays(day, 1);
      if (day > to) return [];
      const row: ChatListRow = {
        id: null,
        title: tidyName(f.title),
        date: day,
        start: `${String(Math.floor(f.starts_minute / 60) % 24).padStart(2, "0")}:${String(f.starts_minute % 60).padStart(2, "0")}`,
        where: placed(f.venue_id, null),
        price: f.cover_ghs == null ? null : Number(f.cover_ghs),
        image: venues.get(f.venue_id)?.image_url ?? null,
        // Short, so that the place after it is not cut off.
        note: `${DAY_NAMES[f.weekday]}s`,
        ...(only(f.audience) ? { who: capital(only(f.audience)!) } : {}),
        venue_id: f.venue_id,
      };
      return [{ f, row }];
    });
    const dated = all.filter(([, g]) => !g.activity).flatMap(([, g]) => g.rows.map(rowOf));
    const list = makeList(from, to, show === "list", [...dated, ...weeklyRows.map((w) => w.row)], toDo);

    let result: object;
    if (show === "list") {
      const inOrder = [...all].sort(([, a], [, b]) => a.rows[0].event_date.localeCompare(b.rows[0].event_date) || String(a.rows[0].start_time).localeCompare(String(b.rows[0].start_time)));
      const brief = (entry: (typeof all)[number]) => {
        const { title, venue, venue_id, area, dates, starts, price, who } = shape(entry);
        return { title, venue, venue_id, area, dates, starts, price, ...(who ? { who } : {}) };
      };
      // Among the events, and counted with them: kept apart, they were said twice ("40 events, plus some weekly nights").
      const everyWeek = weeklyRows.map(({ f, row }) => ({
        title: row.title,
        venue: venues.get(f.venue_id)!.name,
        venue_id: f.venue_id,
        area: nightOf(f).area,
        dates: [`every ${DAY_NAMES[f.weekday]}`],
        starts: row.start,
        price: priceOf(row.price),
        ...(only(f.audience) ? { who: only(f.audience) } : {}),
      }));
      const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
      const howMany = [
        want === "activities" ? "" : many(list.counts.events, "event", "events"),
        want === "events" ? "" : many(list.counts.activities, "thing to do", "things to do"),
      ].filter(Boolean).join(" and ");
      const which = from === to ? `on ${longDay(from)}` : `from ${longDay(from)} to ${longDay(to)}`;
      result = {
        from,
        to,
        ...(want === "activities" ? {} : { total_events: list.counts.events }),
        ...(want === "events" ? {} : { total_activities: list.counts.activities }),
        ...(want === "activities" ? {} : { events: [...inOrder.filter(([, g]) => !g.activity).slice(0, LIST_LIMIT).map(brief), ...everyWeek] }),
        ...(want === "events" ? {} : { activities: inOrder.filter(([, g]) => g.activity).slice(0, LIST_LIMIT).map(brief) }),
        note:
          `They can already see all of these, by day, with every time, place and price. So your whole reply is one sentence like "There ${/^1 /.test(howMany) ? "is" : "are"} ${howMany} ${which}." ` +
          "Add nothing: no count for each day, and no word about a list or an app. Name or describe one only if they asked something more than what is on.",
      };
    } else {
      result = {
        from,
        to,
        events: listed,
        activities: doing,
        weekly_nights: nights,
        ...(totalEvents > listed.length || totalActivities > doing.length
          ? {
              note:
                `${totalEvents} events and ${totalActivities} activities match; these are the first ` +
                `${listed.length} and ${doing.length}, one-off nights before things that run most days. ` +
                "The app puts a button for all of them under your reply.",
            }
          : {}),
      };
    }
    lists.set(result, list);
    return result;
  },
};

/** Who a night is kept for, when it is not everybody. */
function only(audience: Audience | undefined): "ladies only" | "men only" | undefined {
  return audience === "women" ? "ladies only" : audience === "men" ? "men only" : undefined;
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** What it costs to get in, in words the model can repeat. */
const priceOf = (ghs: number | string | null | undefined) =>
  ghs == null ? "not recorded" : Number(ghs) === 0 ? "free entry, per the listing" : `GHS ${Math.round(Number(ghs))} per person`;

/** "Sunday 3 January". */
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");

/** Every day from one to the other. */
function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return null;
  }
}
