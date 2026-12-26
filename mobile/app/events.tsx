import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../src/components/Text";
import { Symbol } from "../src/components/Symbol";
import { GUTTER, radius, space } from "../src/theme";
import { useTheme } from "../src/lib/useTheme";
import { longDate } from "../src/lib/format";
import { eventPrice, eventTime, fetchUpcomingEvents, type EventDetail } from "../src/lib/events";
import { foldIncludes } from "../src/lib/fold";
import { useLook } from "../src/lib/appearance";
import { MoviesOn } from "../src/components/films/MoviesOn";

type Tab = "events" | "activities" | "movies";
const TABS: { id: Tab; label: string; title: string; search: string; hint: string }[] = [
  { id: "events", label: "Events", title: "What's on", search: "Search events", hint: "An event, a place, an area" },
  { id: "movies", label: "Movies", title: "At the cinema", search: "Search movies", hint: "A film, a genre" },
  { id: "activities", label: "Things to do", title: "Things to do", search: "Search things to do", hint: "A class, a place, an area" },
];

type Filter = "all" | "today" | "weekend" | "free";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "today", label: "Today" },
  { id: "weekend", label: "This weekend" },
  { id: "free", label: "Free" },
];

/** The catalogue's kinds of event, as the type filter names them. */
const KIND_LABEL: Record<string, string> = {
  nightlife: "Nightlife",
  music: "Music",
  live_music: "Live music",
  festival: "Festivals",
  arts: "Arts",
  art_show: "Art shows",
  food: "Food and drink",
  outdoor: "Outdoors",
  sports: "Sports",
  wellness: "Wellness",
  workshop: "Workshops",
  tours: "Tours",
  history: "History",
  gaming: "Games",
  other: "Other",
};
const kindLabel = (k: string) => KIND_LABEL[k] ?? k.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase());

/** "Sat 13 Dec", short, for an activity's next date. */
const shortDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string }>();
  const [type, setType] = useState<Tab>(TABS.find((t) => t.id === params.type)?.id ?? "events");
  const tab = TABS.find((t) => t.id === type)!;
  const [events, setEvents] = useState<EventDetail[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  /*
   * Search and the kind of event (owner, 26 Nov 2026). The words are matched
   * against the name, the place, its area, the organiser, the kind and the
   * description, accents and case aside; each word must match somewhere.
   */
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string | null>(null);
  const look = useLook();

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

  const days = useMemo(() => {
    const now = new Date();
    const today = iso(now);
    // This weekend: Friday to Sunday, the one under way or the next.
    const back = now.getDay() === 6 ? 1 : now.getDay() === 0 ? 2 : -((5 - now.getDay() + 7) % 7);
    const fri = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const weekend = new Set([0, 1, 2].map((i) => iso(new Date(fri.getFullYear(), fri.getMonth(), fri.getDate() + i))));
    const words = query.trim().split(/\s+/).filter(Boolean);
    const shown = (events ?? []).filter(
      (e) =>
        e.activity === (type === "activities") &&
        (filter === "today" ? e.event_date === today : filter === "weekend" ? weekend.has(e.event_date) : filter === "free" ? Number(e.cost_ghs) === 0 && e.cost_ghs != null : true) &&
        (!kind || e.category === kind) &&
        (!words.length ||
          words.every((w) =>
            foldIncludes([e.title, e.venue?.name, e.venue?.area, e.organiser_name, kindLabel(e.category), e.description].filter(Boolean).join(" "), w),
          ))
    );
    const by = new Map<string, EventDetail[]>();
    for (const e of shown) by.set(e.event_date, [...(by.get(e.event_date) ?? []), e]);
    return [...by.entries()];
  }, [events, filter, query, kind, type]);

  /*
   * Things to do: each once, at its next date, with how often it is on.
   * Soonest first, then by name.
   */
  const activities = useMemo(() => {
    if (type !== "activities") return [];
    const once = new Map<string, { e: EventDetail; dates: number }>();
    for (const [, list] of days)
      for (const e of list) {
        const key = `${e.title.trim().toLowerCase()}|${e.venue?.id ?? ""}`;
        const cur = once.get(key);
        if (cur) cur.dates++;
        else once.set(key, { e, dates: 1 });
      }
    return [...once.values()];
  }, [days, type]);

  // The kinds on offer, most first, so the row is what is actually on.
  const kinds = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of events ?? []) if (e.activity === (type === "activities")) n.set(e.category, (n.get(e.category) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [events, type]);

  const row = (e: EventDetail, line: string | null) => {
    const price = eventPrice(e.cost_ghs);
    const pic = e.image_url ?? e.venue?.image_url ?? null;
    return (
      <Pressable
        key={e.id}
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
  };

  return (
    <>
      <Stack.Screen options={{ title: tab.title }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View
          accessibilityRole="tablist"
          style={{ marginHorizontal: GUTTER, marginTop: space.md, flexDirection: "row", padding: 4, borderRadius: 22, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
        >
          {TABS.map(({ id, label }) => {
            const on = id === type;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setType(id);
                  setKind(null);
                }}
                style={{ flex: 1, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : "transparent" }}
              >
                <Text variant="subheadline" weight="600" style={{ color: on ? c.background : c.text }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View
          style={{
            marginHorizontal: GUTTER,
            marginTop: space.md,
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            height: 48,
            paddingHorizontal: space.lg,
            borderRadius: 24,
            backgroundColor: look.tile,
            borderWidth: 1,
            borderColor: look.tileEdge,
          }}
        >
          <Symbol name="magnifyingglass" size={16} color={c.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={tab.hint}
            placeholderTextColor={c.textSecondary}
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel={tab.search}
            style={{ flex: 1, color: c.text, fontSize: 17 }}
          />
        </View>
        {type === "movies" ? (
          <MoviesOn query={query} />
        ) : (
        <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: space.md }}>
          {FILTERS.map((f) => {
            const on = f.id === filter;
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f.id)}
                style={{ paddingHorizontal: space.md, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundElement }}
              >
                <Text variant="subheadline" weight="600" style={{ color: on ? c.background : c.text }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {kinds.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: space.sm, paddingBottom: space.xs }}>
            {[null, ...kinds].map((k) => {
              const on = k === kind;
              return (
                <Pressable
                  key={k ?? "any"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setKind(on ? null : k)}
                  style={{
                    paddingHorizontal: space.md,
                    height: 32,
                    borderRadius: 16,
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: on ? c.accent : look.tileEdge,
                    backgroundColor: on ? c.accent : "transparent",
                  }}
                >
                  <Text variant="footnote" weight="600" style={{ color: on ? c.background : c.text }}>
                    {k ? kindLabel(k) : "Any kind"}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {events === null ? null : !days.length ? (
          <Text variant="body" tone="secondary" style={{ paddingHorizontal: GUTTER, marginTop: space.lg }}>
            {query.trim() || kind ? "Nothing matches that. Try other words, or clear a filter." : "Nothing on for that yet."}
          </Text>
        ) : type === "activities" ? (
          <View style={{ marginTop: space.md }}>
            {activities.map(({ e, dates }) =>
              row(e, dates >= 7 ? "Most days" : dates > 1 ? `From ${shortDay(e.event_date)}` : shortDay(e.event_date))
            )}
          </View>
        ) : (
          days.map(([date, list]) => (
            <View key={date} style={{ marginTop: space.lg }}>
              <Text variant="title2" style={{ paddingHorizontal: GUTTER, marginBottom: space.sm }}>
                {longDate(date)}
              </Text>
              {list.map((e) => row(e, eventTime(e.start_time)))}
            </View>
          ))
        )}
        </>
        )}
      </ScrollView>
    </>
  );
}
