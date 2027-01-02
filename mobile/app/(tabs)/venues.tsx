import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../src/components/Text";
import { Symbol } from "../../src/components/Symbol";
import { GUTTER, space, TAB_BAR } from "../../src/theme";
import { useTheme } from "../../src/lib/useTheme";
import { useTabDrawn } from "../../src/lib/behindOpening";
import { listVenues, type VenueListing } from "../../src/lib/data";
import { VENUE_KIND } from "../../src/lib/venueKinds";
import { Bone, Skeleton } from "../../src/components/Skeleton";
import { howMany, narrow, without, type Picked } from "../../src/lib/filters";
import { venueFacets } from "../../src/lib/listFacets";
import { findVenues, searchable } from "../../src/lib/venueSearch";
import { bestFirst, howFar, kmTo, nearestFirst, type Order, type Spot } from "../../src/lib/venueOrder";
import { currentPlace, locationAvailable } from "../../src/lib/location";
import { askFacts, priceLine, useFacts, type ListPrice } from "../../src/lib/venueFacts";
import { FilteredList } from "../../src/components/filters/FilteredList";
import { Choice } from "../../src/components/filters/FilterSheet";
import { record } from "../../src/lib/usage";
import { Body, Display, KenteBand, LookScreen } from "../../src/components/look";
import { useLook } from "../../src/lib/appearance";
import { useSeason } from "../../src/lib/season";
import { CandyCaneBand, FairyLights, festiveInk } from "../../src/components/season/Christmas";

/** Further than this from every place we hold, "near me" is not a useful question. */
const TOO_FAR_KM = 100;

/** Two places side by side, and where the first of them stands in the list. */
interface Pair {
  at: number;
  venues: VenueListing[];
}

/** The list as it was asked for when the app started, until the tab is drawn and takes it. */
let early: Promise<VenueListing[]> | null = null;

/**
 * The tab. What it shows is asked for as the app starts, so that it is there by
 * the time anybody looks, and drawn once the app is open (lib/behindOpening.ts).
 */
export default function VenuesTab() {
  const drawn = useTabDrawn(700);
  useEffect(() => {
    early = listVenues();
    early.catch(() => undefined);
    askFacts();
  }, []);
  return drawn ? <Venues /> : <LookScreen band="none">{null}</LookScreen>;
}

/**
 * Every place we hold, searchable.
 *
 * Browsing is free and so is every row here; the page behind a row is what
 * Pro unlocks. A tab you cannot use without paying is an advert sitting in
 * the navigation, and a list you can search until the one place you want is
 * a reason to pay at the moment it is worth something.
 *
 * Best rated first, or nearest, or by name (27 Dec 2026, venueOrder.ts).
 * "Near me" is worked out on the phone: where somebody is stays with them.
 */
const Venues = memo(function Venues() {
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  // At Christmas every photo has lights along the top (owner, 27 Dec: not the gift ribbons it had).
  const christmas = useSeason().season === "christmas";
  const ink = festiveInk(look.scheme);
  const [venues, setVenues] = useState<VenueListing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Picked>({});
  const [order, setOrder] = useState<Order>("best");
  const [here, setHere] = useState<Spot | null>(null);
  const [finding, setFinding] = useState(false);
  const [nearNote, setNearNote] = useState<{ text: string; settings?: boolean } | null>(null);
  const facts = useFacts();
  const prices = facts?.prices;
  const facets = useMemo(() => venueFacets(facts), [facts]);
  const kind = picked.kind?.[0] ?? "All";
  const near = order === "near" && here !== null;

  useEffect(() => {
    let active = true;
    const asked = early ?? listVenues();
    early = null;
    asked
      .then((v) => active && setVenues(v))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  const ordered = useMemo(() => {
    if (!venues) return [];
    // They arrive by name.
    return order === "near" && here ? nearestFirst(venues, here) : order === "az" ? venues : bestFirst(venues);
  }, [venues, order, here]);

  // What the words find, before any filter: the filters count from this, so they only offer what is there.
  const index = useMemo(() => searchable(ordered, facts), [ordered, facts]);
  // A step behind the letters, so that on a slow phone the box keeps up with whoever is typing in it.
  const typed = useDeferredValue(query);
  const { venues: matched, close, menu } = useMemo(() => findVenues(index, typed), [index, typed]);
  const shown = useMemo(() => narrow(matched, facets, picked), [matched, facets, picked]);
  const rows = useMemo(() => {
    const out: Pair[] = [];
    for (let i = 0; i < shown.length; i += 2) out.push({ at: i, venues: shown.slice(i, i + 2) });
    return out;
  }, [shown]);
  const filters = howMany(facets, picked);

  /*
   * What people look for, once they stop typing (usage_events, 0097): the
   * words, the kind chip, and how many places we hold that match. A search
   * that finds nothing is a venue to sign.
   */
  const needle = typed.trim();
  useEffect(() => {
    if (!venues || needle.length < 2) return;
    // `close`: nothing by that name, and these are near it. Still a place somebody wanted and we do not list, or a slip.
    const t = setTimeout(
      () => record("search", { name: needle, value: shown.length, data: { where: "venues_tab", kind, filters, close } }),
      1500
    );
    return () => clearTimeout(t);
  }, [needle, kind, filters, venues, shown.length, close]);

  // Read when a card is tapped, so that a word typed does not draw every card again.
  const asked = useRef({ needle, kind, filters, order });
  useEffect(() => {
    asked.current = { needle, kind, filters, order };
  });
  const open = useCallback((id: string, index: number) => {
    const { needle: words, ...how } = asked.current;
    record("venue_opened", {
      name: id,
      value: index,
      data: { from: words ? "search" : "browse", ...how, ...(words ? { query: words } : {}) },
    });
    router.push(`/venue/${id}`);
  }, []);

  /** Asked only when somebody taps for it, worked out here, and never sent anywhere. True when the list is now in that order. */
  const goNear = async (): Promise<boolean> => {
    if (finding) return false;
    setNearNote(null);
    setFinding(true);
    const at = await currentPlace();
    setFinding(false);
    const no = (text: string, settings = false) => {
      setNearNote({ text, settings });
      return false;
    };
    if (at === "denied") return no("Location is off for Duro! in Settings. You can turn it on there, or pick an area.", true);
    if (at === "unavailable") return no("We couldn't find where you are just now. Try again in a moment, or pick an area.");
    const nearest = Math.min(...(venues ?? []).map((v) => kmTo(v, at) ?? Infinity));
    if (nearest > TOO_FAR_KM) return no(Number.isFinite(nearest) ? `The nearest place we have is ${howFar(nearest)} away, so the list is as it was.` : "The places have not loaded yet. Try again in a moment.");
    setHere(at);
    setOrder("near");
    return true;
  };
  /** "Near me" is an answer to "where?", so it takes the place of an area, and the question is answered. */
  const answerNear = async (close: () => void) => {
    if (!(await goNear())) return;
    setPicked((p) => without(p, ["town", "area"]));
    close();
  };

  /** Something else chosen, and what was said about finding them is no longer about anything. */
  const pick = (p: Picked) => {
    setNearNote(null);
    setPicked(p);
  };
  const arrange = (o: Order) => {
    setNearNote(null);
    setOrder(o);
  };

  const nearSaid = nearNote ? (
    <View style={{ gap: space.xs }}>
      <Text variant="footnote" tone="secondary" accessibilityLiveRegion="polite">
        {nearNote.text}
      </Text>
      {nearNote.settings ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => void Linking.openSettings()} style={{ alignSelf: "flex-start" }}>
          <Text variant="footnote" tone="tint" weight="600">
            Open Settings
          </Text>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  const nearMe = (close: () => void) => (
    <View style={{ gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: near, busy: finding }}
        onPress={() => (near ? setOrder("best") : void answerNear(close))}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          minHeight: 56,
          paddingHorizontal: space.lg,
          borderRadius: 18,
          borderWidth: 1,
          backgroundColor: near ? look.primary : look.tile,
          borderColor: near ? look.primary : look.tileEdge,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Symbol name="location.fill" size={16} color={near ? look.onPrimary : c.accent} />
        <Text variant="body" weight="600" style={{ flex: 1, color: near ? look.onPrimary : c.text }}>
          {finding ? "Finding you…" : "Near me"}
        </Text>
        {finding ? <ActivityIndicator color={c.textSecondary} /> : near ? <Symbol name="checkmark" size={14} weight="bold" color={look.onPrimary} /> : null}
      </Pressable>
      {nearSaid}
    </View>
  );

  const orders = (
    <View style={{ gap: space.md }}>
      <Text variant="headline">Order</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Choice label="Best rated" on={order === "best"} onPress={() => arrange("best")} />
        {locationAvailable() ? <Choice label={finding ? "Finding you…" : "Nearest"} on={near} onPress={() => (near ? setOrder("best") : void goNear())} /> : null}
        <Choice label="A to Z" on={order === "az"} onPress={() => arrange("az")} />
      </View>
      {nearSaid}
    </View>
  );

  const places = `${shown.length} ${shown.length === 1 ? "place" : "places"}`;
  return (
    <FilteredList
      inset={insets.top}
      bottom={TAB_BAR.clearance}
      top={
        <View style={{ gap: space.md }}>
          {christmas ? <CandyCaneBand /> : <KenteBand />}
          <Text variant="display" style={{ paddingHorizontal: GUTTER, marginTop: space.sm, ...(christmas ? { color: ink.red } : null) }}>
            Venues
          </Text>
        </View>
      }
      query={query}
      onQuery={setQuery}
      hint="A place, an area, a dish"
      label="Search venues"
      items={matched}
      ready={venues !== null}
      facets={facets}
      quick="kind"
      lead={{ keys: ["area", "town"], any: "Anywhere", title: "Where?", icon: near ? "location.fill" : "mappin", tall: true, head: locationAvailable() ? nearMe : undefined, says: near ? "Near me" : null }}
      picked={picked}
      onPick={pick}
      found={places}
      line={near ? `${places}, nearest first` : places}
      also={near}
      start={order}
      onClear={() => {
        pick({});
        if (near) setOrder("best");
      }}
      sheetHead={orders}
      note={close ? `Nothing for “${needle}”. Did you mean one of these?` : menu ? `These all have “${needle}”.` : null}
      rows={rows}
      rowKey={(r) => r.venues[0].id}
      renderRow={(r) => <Cards pair={r} prices={r.venues.map((v) => prices?.[v.id] ?? null)} from={near ? here : null} christmas={christmas} onOpen={open} />}
      empty={
        venues ? undefined : failed ? (
          <Text variant="body" tone="secondary" center style={{ marginTop: space.xl, paddingHorizontal: GUTTER }}>
            We could not load the venues just now.
          </Text>
        ) : (
          <Waiting />
        )
      }
    />
  );
});

const GAP = 12;
/** Two photo cards a row (redesign, 3 Nov 2026). */
const cardWidth = (screen: number) => (screen - GUTTER * 2 - GAP) / 2;

/** Drawn again only when what is on them changes: the bar above them is retyped into all the time. */
const Cards = memo(
  function Cards({ pair, prices, from, christmas, onOpen }: { pair: Pair; prices: (ListPrice | null)[]; from: Spot | null; christmas: boolean; onOpen: (id: string, index: number) => void }) {
    return (
      <View style={{ flexDirection: "row", gap: GAP, paddingHorizontal: GUTTER, paddingTop: 6, paddingBottom: GAP }}>
        {pair.venues.map((v, i) => (
          <Card key={v.id} v={v} index={pair.at + i} price={prices[i]} from={from} christmas={christmas} onOpen={onOpen} />
        ))}
      </View>
    );
  },
  (a, b) =>
    a.pair.at === b.pair.at &&
    a.pair.venues.length === b.pair.venues.length &&
    a.pair.venues.every((v, i) => v === b.pair.venues[i]) &&
    a.prices.every((p, i) => p === b.prices[i]) &&
    a.from === b.from &&
    a.christmas === b.christmas
);

function Card({ v, index, price, from, christmas, onOpen }: { v: VenueListing; index: number; price: ListPrice | null; from: Spot | null; christmas: boolean; onOpen: (id: string, index: number) => void }) {
  const c = useTheme();
  const look = useLook();
  const ink = festiveInk(look.scheme);
  const w = cardWidth(useWindowDimensions().width);
  const h = w * 1.08;
  const km = from ? kmTo(v, from) : null;
  const line = [km == null ? (VENUE_KIND[v.type] ?? v.type) : howFar(km), v.area].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={() => onOpen(v.id, index)}
      accessibilityRole="button"
      accessibilityLabel={[v.name, VENUE_KIND[v.type] ?? v.type, v.area, km == null ? null : `${howFar(km)} away`, price ? priceLine(price) : null].filter(Boolean).join(", ")}
      style={({ pressed }) => ({ width: w, gap: 8, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View
        style={{
          width: w,
          height: h,
          borderRadius: 22,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: v.image_url ? c.skeleton : look.tile,
          borderWidth: v.image_url ? 0 : 1,
          borderColor: look.tileEdge,
        }}
      >
        {v.image_url ? <Image source={{ uri: v.image_url }} style={{ width: w, height: h }} contentFit="cover" transition={150} /> : <Symbol name="building.2" size={28} color={c.textTertiary} />}
        {christmas ? <FairyLights width={w} index={index} photo={!!v.image_url} /> : null}
      </View>
      <View style={{ gap: 1, paddingHorizontal: 2 }}>
        <Display size={16} weight="700" numberOfLines={2}>
          {v.name}
        </Display>
        <Body size={13} tone="secondary" numberOfLines={1}>
          {line}
        </Body>
        {price ? (
          <Body size={13} weight="600" color={christmas ? ink.green : look.colors.accent} numberOfLines={1}>
            {priceLine(price)}
          </Body>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The cards before they arrive, in their places. */
function Waiting() {
  const w = cardWidth(useWindowDimensions().width);
  return (
    <Skeleton style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, rowGap: 18, paddingHorizontal: GUTTER, paddingTop: 6 }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: w, gap: 8 }}>
          <Bone h={w * 1.08} r={22} />
          <Bone w="80%" h={15} />
          <Bone w="55%" h={12} />
        </View>
      ))}
    </Skeleton>
  );
}
