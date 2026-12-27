import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../src/components/Text";
import { Symbol } from "../src/components/Symbol";
import { Button } from "../src/components/Button";
import { SkeletonRows } from "../src/components/Skeleton";
import { GUTTER, radius, space } from "../src/theme";
import { useTheme } from "../src/lib/useTheme";
import { longDate } from "../src/lib/format";
import { eventPrice, eventTime, fetchUpcomingEvents, type EventDetail } from "../src/lib/events";
import { foldIncludes } from "../src/lib/fold";
import { useLook } from "../src/lib/appearance";
import { MoviesOn } from "../src/components/films/MoviesOn";
import { FilteredList } from "../src/components/filters/FilteredList";
import { howMany, narrow, type Picked } from "../src/lib/filters";
import { activityKey, eventFacets, eventKind } from "../src/lib/listFacets";

type Tab = "events" | "activities" | "movies";
const TABS: { id: Tab; label: string; title: string; search: string; hint: string }[] = [
  { id: "events", label: "Events", title: "What's on", search: "Search events", hint: "An event, a place, an area" },
  { id: "movies", label: "Movies", title: "At the cinema", search: "Search movies", hint: "A film, a genre" },
  { id: "activities", label: "Things to do", title: "Things to do", search: "Search things to do", hint: "A class, a place, an area" },
];

/** "Sat 13 Dec", short, for an activity's next date. */
const shortDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** A day's heading, or something on, with when in a few words. */
type Row = { day: string } | { e: EventDetail; line: string | null };

/**
 * What's on (owner, 5 Nov 2026: "build a nice page for events, even the ones
 * from the gaderin"): every event for the next four weeks, by day, each
 * opening its own page. Gaderin's listings are here too and book on Gaderin.
 *
 * Events and things to do apart (owner, 9 Dec 2026: "a painting class would
 * be an activity, a rave or food festival or party or dj set is an event").
 * Events stay by day. An activity is on most days, so it is listed once,
 * with when it is next on, instead of a pottery class on every one of the
 * next eleven days. ?type=activities opens on things to do.
 *
 * And the cinema (owner, 26 Dec 2026: "like venues and events, give movies
 * also a page to tap into"): every film showing, each opening its own page.
 * ?type=movies opens on it.
 */
export default function EventsPage() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string }>();
  const [type, setType] = useState<Tab>(TABS.find((t) => t.id === params.type)?.id ?? "events");
  const tab = TABS.find((t) => t.id === type)!;
  const [events, setEvents] = useState<EventDetail[] | null>(null);
  /*
   * Search and the kind of event (owner, 26 Nov 2026). The words are matched
   * against the name, the place, its area, the organiser, the kind and the
   * description, accents and case aside; each word must match somewhere.
   * Each tab keeps its own filters: Osu for events is not Osu for a class.
   */
  const [query, setQuery] = useState("");
  const [byTab, setByTab] = useState<Record<Tab, Picked>>({ events: {}, activities: {}, movies: {} });
  const picked = byTab[type];
  const setPicked = (p: Picked) => setByTab((cur) => ({ ...cur, [type]: p }));
  const facets = useMemo(() => eventFacets(), []);

  // Read when it is first needed: somebody here for a film has not asked for four weeks of events.
  const wantsEvents = type !== "movies";
  useEffect(() => {
    if (!wantsEvents || events) return;
    let on = true;
    void fetchUpcomingEvents().then((x) => on && setEvents(x));
    return () => {
      on = false;
    };
  }, [wantsEvents, events]);

  // What the words find on this tab, before any filter: the filters count from this.
  const matched = useMemo(() => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    return (events ?? []).filter(
      (e) =>
        e.activity === (type === "activities") &&
        words.every((w) => foldIncludes([e.title, e.venue?.name, e.venue?.area, e.organiser_name, eventKind(e.category), e.description].filter(Boolean).join(" "), w))
    );
  }, [events, query, type]);

  // Soonest first, as they are read.
  const { rows, count } = useMemo(() => {
    const shown = narrow(matched, facets, picked);
    const out: Row[] = [];
    if (type === "activities") {
      /*
       * Things to do: each once, at its next date, with how often it is on.
       */
      const once = new Map<string, { e: EventDetail; dates: number }>();
      for (const e of shown) {
        const cur = once.get(activityKey(e));
        if (cur) cur.dates++;
        else once.set(activityKey(e), { e, dates: 1 });
      }
      for (const { e, dates } of once.values()) out.push({ e, line: dates >= 7 ? "Most days" : dates > 1 ? `From ${shortDay(e.event_date)}` : shortDay(e.event_date) });
      return { rows: out, count: once.size };
    }
    let day = "";
    for (const e of shown) {
      if (e.event_date !== day) out.push({ day: (day = e.event_date) });
      out.push({ e, line: eventTime(e.start_time) });
    }
    return { rows: out, count: shown.length };
  }, [matched, facets, picked, type]);

  const found = type === "activities" ? `${count} ${count === 1 ? "thing" : "things"} to do` : `${count} ${count === 1 ? "event" : "events"}`;
  const tabs = <Tabs type={type} onChange={setType} />;
  const bottom = insets.bottom + space.xxl;

  return (
    <>
      <Stack.Screen options={{ title: tab.title }} />
      {type === "movies" ? (
        <MoviesOn top={tabs} bottom={bottom} query={query} onQuery={setQuery} hint={tab.hint} label={tab.search} picked={picked} onPick={setPicked} />
      ) : (
        <FilteredList
          top={tabs}
          bottom={bottom}
          query={query}
          onQuery={setQuery}
          hint={tab.hint}
          label={tab.search}
          items={matched}
          ready={events !== null}
          facets={facets}
          quick="when"
          lead={{ keys: ["kind"], any: "Every kind", title: "What kind?", icon: "square.grid.2x2" }}
          picked={picked}
          onPick={setPicked}
          unit={type === "activities" ? activityKey : undefined}
          found={found}
          start={type}
          onClear={() => setPicked({})}
          rows={rows}
          rowKey={(r) => ("day" in r ? r.day : r.e.id)}
          renderRow={(r) => ("day" in r ? <Day date={r.day} /> : <EventRow e={r.e} line={r.line} />)}
          empty={
            events === null ? (
              <SkeletonRows rows={7} thumb={72} />
            ) : query.trim() || howMany(facets, picked) ? undefined : (
              <View style={{ paddingHorizontal: GUTTER, paddingTop: space.xl, gap: space.md, alignItems: "flex-start" }}>
                <Text variant="body" tone="secondary">
                  Nothing on yet.
                </Text>
                {/* An empty answer and a read that failed look the same from here. */}
                <Button title="Look again" kind="tinted" size="medium" onPress={() => setEvents(null)} />
              </View>
            )
          }
        />
      )}
    </>
  );
}

function Tabs({ type, onChange }: { type: Tab; onChange: (t: Tab) => void }) {
  const c = useTheme();
  const look = useLook();
  return (
    <View
      accessibilityRole="tablist"
      style={{ marginHorizontal: GUTTER, marginTop: space.md, marginBottom: space.xs, flexDirection: "row", padding: 4, borderRadius: 22, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
    >
      {TABS.map(({ id, label }) => {
        const on = id === type;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(id)}
            style={{ flex: 1, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? look.primary : "transparent" }}
          >
            <Text variant="subheadline" weight="600" style={{ color: on ? look.onPrimary : c.text }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const Day = ({ date }: { date: string }) => (
  <Text variant="title2" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingTop: space.lg, paddingBottom: space.xs }}>
    {longDate(date)}
  </Text>
);

/** Not drawn again for every letter typed above it. */
const EventRow = memo(function EventRow({ e, line }: { e: EventDetail; line: string | null }) {
  const c = useTheme();
  const price = eventPrice(e.cost_ghs);
  const pic = e.image_url ?? e.venue?.image_url ?? null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/event/${e.id}`)}
      style={({ pressed }) => ({ flexDirection: "row", gap: space.md, paddingHorizontal: GUTTER, paddingVertical: space.sm, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 72, height: 72, borderRadius: radius.row, overflow: "hidden", backgroundColor: c.backgroundElement, alignItems: "center", justifyContent: "center" }}>
        {pic ? <Image source={{ uri: pic }} style={{ width: 72, height: 72 }} contentFit="cover" /> : <Symbol name="sparkles" size={20} color={c.accent} />}
      </View>
      <View style={{ flex: 1, justifyContent: "center", gap: 2 }}>
        <Text variant="headline" numberOfLines={2}>
          {e.title}
        </Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {[line, e.venue?.name, e.venue?.area].filter(Boolean).join(" · ")}
        </Text>
        {price ? (
          <Text variant="footnote" tone="tint" weight="600">
            {price}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});
