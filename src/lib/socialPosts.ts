import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetchAll";
import { tidyName } from "./nudges";
import { menuUrl } from "./menuPage";
import type { WeekendPick } from "./weekendPost";
import type { FlyerFormat, FlyerRow, FlyerSpec, FlyerTheme } from "./flyer";
import { DAY, addDays, shortDate, weekday, type LineupItem } from "./lineupText";

export { lineupCaption, lineupSections, rangeLabel, type LineupItem } from "./lineupText";

/*
 * What the social team posts (owner, 15 Nov 2026): the weekend post, and
 * lineups of what is on over the coming weeks, each as a flyer spec and a
 * caption. Only events Duro! holds, and only one-offs: a weekly night is not
 * news in a lineup.
 */

/**
 * One-off events from `from` to `to`, first date first. An event is one-off
 * when its dates run without a gap (a two-day festival counts), looked at a
 * month either side so a weekly night is seen for what it is. At most `max`,
 * preferring ones with a place, a price and a picture.
 */
export async function lineup(
  db: SupabaseClient,
  from: string,
  to: string,
  max = 16
): Promise<{ items: LineupItem[]; total: number; top: (n: number) => LineupItem[] }> {
  type E = { id: string; title: string; event_date: string; start_time: string | null; cost_ghs: number | null; image_url: string | null; audience: string | null; venue_id: string | null; venues: { name: string; areas: { name: string } | null } | null; areas: { name: string } | null };
  /*
   * In pages. One read asked for 5,000 rows and the database gives 1,000 at
   * most: two months of events around the dates are more than that since
   * Gaderin's daily activities, so the read ended mid-December and every
   * lineup from 18 Dec said nothing was on (fixed 18 Dec 2026).
   */
  const data = await fetchAllRows<E>((a, b) =>
    db
      .from("events")
      .select("id, title, event_date, start_time, cost_ghs, image_url, audience, venue_id, venues(name, areas(name)), areas(name)")
      .eq("is_active", true)
      .gte("event_date", addDays(from, -28))
      .lte("event_date", addDays(to, 28))
      .order("event_date")
      .order("id")
      .range(a, b) as unknown as PromiseLike<{ data: E[] | null; error: unknown }>
  ).catch(() => [] as E[]);
  const byTitle = new Map<string, E[]>();
  for (const e of data) {
    if (e.audience && e.audience !== "everyone") continue;
    const key = e.title.trim().toLowerCase();
    byTitle.set(key, [...(byTitle.get(key) ?? []), e]);
  }
  const items: (LineupItem & { score: number })[] = [];
  for (const runs of byTitle.values()) {
    const dates = [...new Set(runs.map((r) => r.event_date))].sort();
    const gapless = dates.every((d, i) => i === 0 || d === addDays(dates[i - 1], 1));
    if (!gapless || dates[0] < from || dates[0] > to) continue;
    const e = runs[0];
    const price = e.cost_ghs == null ? null : Number(e.cost_ghs) === 0 ? "Free" : `GHS ${Math.round(Number(e.cost_ghs))}`;
    items.push({
      title: tidyName(e.title),
      first: dates[0],
      last: dates[dates.length - 1],
      where: [e.venues?.name ? tidyName(e.venues.name) : null, e.venues?.areas?.name ?? e.areas?.name ?? null].filter(Boolean).join(", ") || null,
      price,
      eventId: e.id,
      score: (e.venue_id ? 1 : 0) + (price ? 1 : 0) + (e.image_url ? 1 : 0),
    });
  }
  const ranked = [...items].sort((a, b) => b.score - a.score || a.first.localeCompare(b.first));
  // The n best, in date order: a shorter picture from the same read.
  const top = (n: number) => ranked.slice(0, n).sort((a, b) => a.first.localeCompare(b.first) || a.title.localeCompare(b.title)).map(({ score: _s, ...i }) => i);
  return { items: top(max), total: items.length, top };
}

/** The weekend post's cover as a schedule: a ribbon per pick. */
export function weekendSpec(days: string[], picks: WeekendPick[], theme: FlyerTheme = "rose", format: FlyerFormat = "post"): FlyerSpec {
  // Events in date order first, then the film and the places.
  const ordered = [...picks].sort((a, b) => (a.iso ?? "9").localeCompare(b.iso ?? "9"));
  const rows: FlyerRow[] = ordered.map((p) => {
    const sub = [p.where, p.kind === "event" ? p.when.split(", ")[1] : p.when, p.price].filter(Boolean).join(" · ");
    if (p.kind === "event" && p.iso) return { date: shortDate(p.iso), title: p.title, day: DAY[weekday(p.iso)], sub };
    return { date: p.kind === "film" ? "Showing" : "Any night", title: p.title, sub: [p.where, p.price].filter(Boolean).join(" · ") };
  });
  return {
    layout: "schedule",
    theme,
    format,
    eyebrow: `${shortDate(days[0])} – ${shortDate(days[2])}`,
    title: "This weekend",
    title2: "in Accra.",
    sections: [{ rows }],
    cta: "Plan it on the Duro! app",
  };
}

/**
 * Card i (1 to 5) of the weekend post: one pick and its photo. An event's
 * date becomes the sticker ("Saturday 19 Dec, 8pm"). The picture route draws
 * it with `image`; Admin → Social opens it in the Flyer maker by the pick's
 * ids instead (editableCard), since the maker never takes a picture's address.
 */
export function weekendCardSpec(picks: WeekendPick[], i: number, theme: FlyerTheme, format: FlyerFormat): Extract<FlyerSpec, { layout: "photo" }> {
  const p = picks[i - 1];
  const [dayName, time] = p.when.split(", ");
  const dated = p.kind === "event" && p.iso ? `${dayName} ${shortDate(p.iso)}${time ? `, ${time}` : ""}` : null;
  return {
    layout: "photo",
    theme,
    format,
    badge: dated ?? `${i} of ${picks.length} · This weekend in Accra`,
    eyebrow: dated ? `${i} of ${picks.length} · This weekend in Accra` : p.kind === "film" ? "At the cinema" : "Dinner any night",
    title: p.title,
    sub: p.where ?? undefined,
    chip: p.price ?? undefined,
    image: p.image,
  };
}

/** A weekend card as the Flyer maker takes it: the photo named by id (a film's poster by its showing). */
export function editableCard(picks: WeekendPick[], i: number, theme: FlyerTheme, format: FlyerFormat): Record<string, unknown> {
  const { image: _image, ...rest } = weekendCardSpec(picks, i, theme, format);
  const p = picks[i - 1];
  const photo = p.eventId ? { eventId: p.eventId } : p.filmId ? { filmId: p.filmId } : p.venueId ? { venueId: p.venueId } : {};
  return { ...rest, ...photo };
}

/*
 * Quick flyers (owner, 15 Nov 2026): pick a place or an event and a kind of
 * post, and the flyer and its caption come filled in from what Duro! holds.
 * The caption tags the place's Instagram, so the place can share it.
 */
export type QuickType = "spotlight" | "menu" | "datenight" | "poster" | "savedate";
export const QUICK_TYPES: Record<"venue" | "event", { id: QuickType; label: string }[]> = {
  venue: [
    { id: "spotlight", label: "Place spotlight" },
    { id: "menu", label: "Menu with prices" },
    { id: "datenight", label: "Date night idea" },
  ],
  event: [
    { id: "poster", label: "Event poster" },
    { id: "savedate", label: "Save the date" },
  ],
};

const LONG_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const time12 = (t: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const tag = (handle: string | null | undefined) => (handle ? ` @${handle.replace(/^@/, "")}` : "");
const firstSentence = (t: string | null) => (t ? t.split(/(?<=\.)\s/)[0] : undefined);
const HASHTAGS = "#Accra #ThingsToDoInAccra #AccraFood #Ghana #DuroPlans";

export type QuickFlyer = { spec: FlyerSpec & { venueId?: string; eventId?: string }; caption: string };

export async function quickFlyer(db: SupabaseClient, kind: "venue" | "event", id: string, type: QuickType, theme: FlyerTheme, format: FlyerFormat): Promise<QuickFlyer | null> {
  if (kind === "event") {
    const { data } = await db
      .from("events")
      .select("id, title, event_date, start_time, cost_ghs, description, venues(name, instagram_handle, areas(name)), areas(name)")
      .eq("id", id)
      .maybeSingle();
    const e = data as unknown as {
      id: string;
      title: string;
      event_date: string;
      start_time: string | null;
      cost_ghs: number | null;
      description: string | null;
      venues: { name: string; instagram_handle: string | null; areas: { name: string } | null } | null;
      areas: { name: string } | null;
    } | null;
    if (!e) return null;
    const title = tidyName(e.title);
    const place = [e.venues?.name ? tidyName(e.venues.name) : null, e.venues?.areas?.name ?? e.areas?.name ?? null].filter(Boolean).join(", ");
    const when = [`${LONG_DAY[weekday(e.event_date)]} ${shortDate(e.event_date)}`, time12(e.start_time)].filter(Boolean).join(", ");
    const price = e.cost_ghs == null ? null : Number(e.cost_ghs) === 0 ? "Free entry" : `GHS ${Math.round(Number(e.cost_ghs))} a person`;
    const caption = [
      `${title}${place ? ` at ${place}` : ""}, ${when}.${price ? ` ${price}.` : ""}${tag(e.venues?.instagram_handle)}`,
      "",
      "Make a night of it: dinner before, drinks after, real prices and the ride there, planned in a minute on Duro!. Link in bio.",
      "",
      HASHTAGS,
    ].join("\n");
    if (type === "savedate") {
      return {
        spec: {
          layout: "text",
          theme,
          format,
          eyebrow: "Save the date",
          title: `${shortDate(e.event_date)}.`,
          title2: title,
          body: [place, time12(e.start_time), price].filter(Boolean).join(" · ") || undefined,
          cta: "Plan it on the Duro! app",
        },
        caption,
      };
    }
    return {
      spec: { layout: "photo", theme, format, eventId: e.id, badge: when, eyebrow: place || undefined, title, sub: firstSentence(e.description), chip: price ?? undefined, cta: "Plan it on the Duro! app" },
      caption,
    };
  }

  const { data } = await db.from("venues").select("id, name, type, instagram_handle, menu_shared_from, description, areas(name)").eq("id", id).maybeSingle();
  const v = data as unknown as {
    id: string;
    name: string;
    type: string;
    instagram_handle: string | null;
    menu_shared_from: string | null;
    description: string | null;
    areas: { name: string } | null;
  } | null;
  if (!v) return null;
  const name = tidyName(v.name);
  const area = v.areas?.name ?? null;
  const { data: dishes } = await db
    .from("menu_items")
    .select("name, price_ghs, category, recommend_count")
    .eq("venue_id", v.menu_shared_from || v.id)
    .gt("price_ghs", 0)
    .limit(400);
  const menu = ((dishes ?? []) as { name: string; price_ghs: number; category: string; recommend_count: number | null }[]).map((d) => ({ ...d, price_ghs: Number(d.price_ghs) }));
  const mains = menu.filter((d) => d.category === "main").map((d) => d.price_ghs).sort((a, b) => a - b);
  const typical = mains.length >= 3 ? mains[Math.floor(mains.length / 2)] : null;
  const two = typical ? `Two mains from about GHS ${Math.round(typical * 2)}` : null;
  const link = menuUrl(v.id, v.name, area);
  const caption = [
    `${name}${area ? `, ${area}` : ""}.${tag(v.instagram_handle)}`,
    v.description ? `\n${v.description.split(/(?<=\.)\s/).slice(0, 2).join(" ")}` : "",
    two ? `\n${two}. The full menu with prices: ${link}` : `\nMenu and prices: ${link}`,
    "",
    "Plan a night around it, with the ride there, on Duro!. Link in bio.",
    "",
    HASHTAGS,
  ].join("\n");

  if (type === "menu") {
    // Dishes people pick most first, mains before the rest.
    const picked = [...menu]
      .sort((a, b) => (b.recommend_count ?? 0) - (a.recommend_count ?? 0) || Number(b.category === "main") - Number(a.category === "main"))
      .slice(0, format === "story" ? 14 : format === "square" ? 7 : 10);
    return {
      spec: {
        layout: "list",
        theme,
        format,
        eyebrow: [area, "prices from the menu"].filter(Boolean).join(" · "),
        title: name,
        title2: "menu.",
        sections: [{ rows: picked.map((d) => ({ date: `GHS ${Math.round(d.price_ghs)}`, title: d.name })) }],
        cta: "Full menu on duroplans.com",
      },
      caption,
    };
  }
  if (type === "datenight") {
    return {
      spec: {
        layout: "photo",
        theme,
        format,
        venueId: v.id,
        badge: "Date night idea",
        eyebrow: area ?? undefined,
        title: name,
        sub: typical ? `Dinner for two from about GHS ${Math.round(typical * 2)}` : undefined,
        chip: "Plan the night in a minute",
        cta: "Plan it on the Duro! app",
      },
      caption,
    };
  }
  return {
    spec: {
      layout: "photo",
      theme,
      format,
      venueId: v.id,
      badge: area ?? undefined,
      eyebrow: v.type === "restaurant" ? "Where to eat" : v.type === "lounge" ? "Where to drink" : "Where to go",
      title: name,
      sub: firstSentence(v.description),
      chip: two ?? undefined,
      cta: "Plan it on the Duro! app",
    },
    caption,
  };
}
