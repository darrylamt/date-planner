import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LayoutAnimation, Pressable, TextInput, View, type LayoutChangeEvent } from "react-native";
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Body, Display } from "../look";
import { Rise } from "../motion";
import { Bone, Skeleton } from "../Skeleton";
import { Symbol } from "../Symbol";
import { availability } from "./ItemSheet";
import { EDGE } from "./VenueTop";
import { HAIRLINE } from "../../theme";
import { useLook } from "../../lib/appearance";
import { fold } from "../../lib/fold";
import { ghs } from "../../lib/format";
import { byPrice, calmName, kindsOf, noteOf, type Kind } from "../../lib/menuKinds";
import type { MenuItem } from "../../lib/types";

/*
 * The menu as a short list of kinds, each opening where it is (owner, 1 Jan
 * 2027: "i like this menu style"). The middle menu has a hundred and twenty
 * dishes on it and the longest four hundred and fifty: what is under the menu
 * on the page should not be that far away.
 */

/** A menu no longer than this is simply there. */
const SHORT = 8;
/** Past this many, it can be searched. */
const SEARCHABLE = 12;
/** What is drawn the moment a kind opens, which is more than a screen of it. The rest comes a moment later. */
const AT_ONCE = 24;
/** As many as a search shows: by then another letter is quicker than reading on. */
const FOUND = 60;
/** What people here recommended, as a kind of its own. */
const LIKED = "Most recommended";

const money = (n: number) => (n > 0 ? ghs(n) : "Free");
/** In a list that says GHS once, over all of it. */
const bare = (n: number) => (n > 0 ? ghs(n).replace("GHS ", "") : "Free");
const cost = (m: MenuItem) => Number(m.price_ghs) || 0;

/** "from GHS 85", or the price itself where there is only one. */
function fromWords(k: Kind): string {
  const dearest = cost(k.items[k.items.length - 1]);
  if (dearest <= 0) return "Free";
  return k.from === dearest ? ghs(dearest) : `from ${ghs(k.from)}`;
}

/** What the page knows about its menu: the kinds, which are open, and where on the page each of those is. */
export interface MenuState {
  kinds: Kind[];
  /** No kinds to choose between: the list is simply there. */
  plain: boolean;
  open: ReadonlySet<string>;
  /** Somebody has opened or closed one. */
  used: boolean;
  toggle: (name: string) => void;
  /** Where each open one is, from the top of the page's content. */
  spans: SharedValue<{ name: string; top: number; end: number }[]>;
  place: (name: string, top: number, height: number) => void;
}

export function useMenuState(menu: MenuItem[] | null, type: string | null | undefined): MenuState {
  const kinds = useMemo(() => {
    if (!menu || !type) return [];
    const liked = menu.filter((m) => (m.recommend_count ?? 0) > 0).sort((a, b) => (b.recommend_count ?? 0) - (a.recommend_count ?? 0));
    const all = kindsOf(menu, type);
    return liked.length && menu.length > SHORT ? [{ name: LIKED, items: liked.slice(0, 8), from: Math.min(...liked.map(cost)) }, ...all] : all;
  }, [menu, type]);
  // Open from the start: what people recommend, and what there is to do at a place people go to for that.
  const [touched, setTouched] = useState<ReadonlySet<string> | null>(null);
  const first = useMemo(() => new Set(kinds.filter((k) => k.name === LIKED || (k.name === "Things to do" && k === kinds[0] && k.items.length <= AT_ONCE)).map((k) => k.name)), [kinds]);
  const open = touched ?? first;

  const spans = useSharedValue<{ name: string; top: number; end: number }[]>([]);
  const places = useRef(new Map<string, { top: number; end: number }>());
  const tell = useCallback(
    (now: ReadonlySet<string>) => {
      spans.value = [...places.current].filter(([name]) => now.has(name)).map(([name, p]) => ({ name, ...p }));
    },
    [spans]
  );
  useEffect(() => tell(open), [open, tell]);
  const opened = useRef(open);
  opened.current = open;
  const place = useCallback(
    (name: string, top: number, height: number) => {
      const was = places.current.get(name);
      if (was && was.top === top && was.end === top + height) return;
      places.current.set(name, { top, end: top + height });
      tell(opened.current);
    },
    [tell]
  );
  const toggle = useCallback((name: string) => {
    const next = new Set(opened.current);
    if (!next.delete(name)) next.add(name);
    setTouched(next);
  }, []);
  return { kinds, plain: kinds.length < 2 || (menu?.length ?? 0) <= SHORT, open, used: touched !== null, toggle, spans, place };
}

/* ── one kind, and one dish ───────────────────────────────────────────── */

/** The kind's own line: what it is, how many, and where its prices start. */
function KindLine({ kind, open, onPress, line = true }: { kind: Kind; open: boolean; onPress: () => void; line?: boolean }) {
  const look = useLook();
  const c = look.colors;
  const n = kind.items.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${kind.name}, ${n} ${n === 1 ? "item" : "items"}, ${fromWords(kind)}`}
      onPress={onPress}
      style={({ pressed }) => ({ marginHorizontal: EDGE, borderTopWidth: line ? HAIRLINE : 0, borderTopColor: c.border, flexDirection: "row", alignItems: "center", minHeight: KIND_LINE, paddingVertical: 11, gap: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 9 }}>
        <Display size={21} weight="800" style={{ lineHeight: 28, letterSpacing: -0.7, flexShrink: 1 }}>
          {kind.name}
        </Display>
        <Body size={14} weight="500" tone="tertiary" style={{ flexGrow: 1 }}>
          {String(n)}
        </Body>
        <Body size={15} weight="500" tone="secondary">
          {open ? "GHS" : fromWords(kind)}
        </Body>
      </View>
      <Symbol name={open ? "chevron.up" : "chevron.down"} size={13} weight="semibold" color={c.textTertiary} />
    </Pressable>
  );
}
/** How tall that line is. The one held under the header is the same. */
const KIND_LINE = 51;
/** How long the names are, until they are known. */
const COMING = [64, 96, 76, 122, 88];

const Dish = memo(function Dish({ item, kind, onPress, withGhs = false }: { item: MenuItem; /** What it is listed under. */ kind?: string; onPress: (item: MenuItem) => void; /** Where nothing above it says what the figures are in. */ withGhs?: boolean }) {
  const look = useLook();
  const c = look.colors;
  const when = availability(item);
  const name = calmName(item.name);
  const note = noteOf(item, kind);
  const liked = item.recommend_count ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, money(cost(item)), when].filter(Boolean).join(", ")}
      onPress={() => onPress(item)}
      style={({ pressed }) => ({ flexDirection: "row", gap: 16, paddingHorizontal: EDGE, paddingVertical: 11, backgroundColor: pressed ? c.backgroundElement : "transparent" })}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Body size={16} weight="600" style={{ lineHeight: 21 }}>
          {name}
        </Body>
        {note ? (
          <Body size={13.5} tone="secondary" numberOfLines={1} style={{ lineHeight: 18 }}>
            {note}
          </Body>
        ) : null}
        {when ? (
          <Body size={13} weight="600" color={c.accent} style={{ lineHeight: 18 }}>
            {when}
          </Body>
        ) : null}
        {liked > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 }}>
            <Symbol name="hand.thumbsup.fill" size={11} color={c.accent} />
            <Body size={13} weight="600" color={c.accent} style={{ lineHeight: 18 }}>
              {String(liked)}
            </Body>
          </View>
        ) : null}
      </View>
      {item.image_url ? <Image source={{ uri: item.image_url }} style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: c.skeleton }} contentFit="cover" transition={150} /> : null}
      <Body size={16} weight="600" style={{ lineHeight: 21, fontVariant: ["tabular-nums"] }}>
        {withGhs ? money(cost(item)) : bare(cost(item))}
      </Body>
    </Pressable>
  );
});

/** The dishes of a kind: a screen of them at once, and the rest as soon as that is drawn. */
function Dishes({ items, kind, onItem, withGhs }: { items: MenuItem[]; kind?: string; onItem: (item: MenuItem) => void; withGhs?: boolean }) {
  const [all, setAll] = useState(items.length <= AT_ONCE);
  useEffect(() => {
    if (all) return;
    const t = setTimeout(() => setAll(true), 320);
    return () => clearTimeout(t);
  }, [all]);
  return (
    <>
      {(all ? items : items.slice(0, AT_ONCE)).map((m) => (
        <Dish key={m.id} item={m} kind={kind} onPress={onItem} withGhs={withGhs} />
      ))}
    </>
  );
}

/* ── the whole of it ──────────────────────────────────────────────────── */

export const VenueMenu = memo(function VenueMenu({
  state,
  menu,
  failed,
  onRetry,
  title,
  empty,
  service,
  tax,
  onItem,
  searching,
  onSearching,
  tall,
}: {
  state: MenuState;
  /** Null while it is read. */
  menu: MenuItem[] | null;
  failed: boolean;
  onRetry: () => void;
  /** "Menu", or "Prices" where what is sold is not food. */
  title: string;
  /** Said when there is none. Nothing at all is shown when there is nothing to say. */
  empty: string | null;
  /** What the bill here adds, in per cent, where that is known. */
  service: number | null;
  tax: number | null;
  onItem: (item: MenuItem) => void;
  searching: boolean;
  /** And where on the page the search is. */
  onSearching: (on: boolean, at: number) => void;
  /** Room under the header: what a search finds is given at least that, so the page does not jump as it narrows. */
  tall: number;
}) {
  const look = useLook();
  const c = look.colors;
  const { kinds, plain, open, toggle, place } = state;
  const [query, setQuery] = useState("");
  const needle = fold(useDeferredValue(query).trim());
  const found = useMemo(() => {
    if (!searching || !needle || !menu) return null;
    const named: MenuItem[] = [];
    const noted: MenuItem[] = [];
    for (const m of menu) {
      if (fold(m.name).includes(needle)) named.push(m);
      else if (fold(m.notes ?? "").includes(needle)) noted.push(m);
    }
    return [...named.sort(byPrice), ...noted.sort(byPrice)];
  }, [searching, needle, menu]);

  // Where each kind is on the page: this block's own place, the list's in it, and the kind's in that.
  const block = useRef(0);
  const list = useRef(0);
  const own = useRef(new Map<string, { y: number; height: number }>());
  const settle = useCallback(() => own.current.forEach((p, name) => place(name, block.current + list.current + p.y, p.height)), [place]);

  const press = useCallback(
    (name: string) => {
      void Haptics.selectionAsync();
      LayoutAnimation.configureNext(LayoutAnimation.create(240, "easeInEaseOut", "opacity"));
      toggle(name);
    },
    [toggle]
  );
  const search = (on: boolean) => {
    setQuery("");
    onSearching(on, block.current + 12);
  };
  const charges = [service ? `a ${service}% service charge` : null, tax ? `${tax}% VAT and levies` : null].filter(Boolean);

  if (menu && !menu.length && !failed && !empty) return null;
  const searchable = (menu?.length ?? 0) > SEARCHABLE;
  return (
    <View
      style={{ paddingTop: 20 }}
      onLayout={(e: LayoutChangeEvent) => {
        block.current = e.nativeEvent.layout.y;
        settle();
      }}
    >
      {searching ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: EDGE, paddingRight: EDGE - 12, height: 44, marginBottom: 8 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 9, height: 44, borderRadius: 22, paddingHorizontal: 15, backgroundColor: c.backgroundElement }}>
            <Symbol name="magnifyingglass" size={16} color={c.textTertiary} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${menu?.length ?? ""} items`}
              placeholderTextColor={c.textTertiary}
              selectionColor={c.accent}
              autoCorrect={false}
              returnKeyType="search"
              maxFontSizeMultiplier={1.2}
              style={{ flex: 1, height: 44, fontFamily: "Figtree_500Medium", fontSize: 16, color: c.text }}
            />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Stop searching" onPress={() => search(false)} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
            <Symbol name="xmark" size={16} weight="semibold" color={c.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, paddingLeft: EDGE, paddingRight: EDGE - 11, marginBottom: 2 }}>
          <Display size={27} weight="800" style={{ flex: 1, lineHeight: 36, letterSpacing: -0.9 }}>
            {title}
          </Display>
          {searchable ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Search the ${title === "Menu" ? "menu" : "prices"}`} onPress={() => search(true)} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
              <Symbol name="magnifyingglass" size={20} weight="medium" color={c.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      )}

      {failed ? (
        <View style={{ paddingHorizontal: EDGE, gap: 2, alignItems: "flex-start" }}>
          <Body size={16} tone="secondary">
            {title === "Menu" ? "The menu didn't load." : "The prices didn't load."}
          </Body>
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
            <Body size={16} weight="700" color={c.accent}>
              Try again
            </Body>
          </Pressable>
        </View>
      ) : !menu ? (
        <Skeleton>
          {COMING.map((w) => (
            <View key={w} style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, minHeight: KIND_LINE, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Bone w={w} h={17} />
              <Bone w={92} h={13} />
            </View>
          ))}
        </Skeleton>
      ) : !menu.length ? (
        <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE }}>
          {empty ?? ""}
        </Body>
      ) : searching ? (
        <View style={{ minHeight: tall }}>
          {(found ?? []).slice(0, FOUND).map((m) => (
            <Dish key={m.id} item={m} onPress={onItem} withGhs />
          ))}
          {found && !found.length ? (
            <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE, paddingTop: 8 }}>
              {`Nothing here matches “${query.trim()}”.`}
            </Body>
          ) : found && found.length > FOUND ? (
            <Body size={15} tone="secondary" style={{ paddingHorizontal: EDGE, paddingVertical: 12 }}>
              {`And ${found.length - FOUND} more. Keep typing.`}
            </Body>
          ) : null}
        </View>
      ) : plain ? (
        <Rise distance={6}>
          <Dishes items={kinds.length > 1 ? kinds.flatMap((k) => k.items) : (kinds[0]?.items ?? [])} onItem={onItem} withGhs />
        </Rise>
      ) : (
        <View
          onLayout={(e: LayoutChangeEvent) => {
            list.current = e.nativeEvent.layout.y;
            settle();
          }}
        >
          {kinds.map((k) => {
            const on = open.has(k.name);
            return (
              <View
                key={k.name}
                onLayout={(e: LayoutChangeEvent) => {
                  const { y, height } = e.nativeEvent.layout;
                  own.current.set(k.name, { y, height });
                  place(k.name, block.current + list.current + y, height);
                }}
              >
                <KindLine kind={k} open={on} onPress={() => press(k.name)} />
                {on ? (
                  <View style={{ marginTop: -4, paddingBottom: 9 }}>
                    <Dishes items={k.items} kind={k.name} onItem={onItem} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      {charges.length && menu?.length ? (
        <Body size={14} tone="secondary" style={{ paddingHorizontal: EDGE, paddingTop: 12 }}>
          {`The bill here adds ${charges.join(" and ")}. Plans count it.`}
        </Body>
      ) : null}
    </View>
  );
});

/**
 * The kind whose dishes are going by, held under the header: a hundred and
 * fifty spirits say what they are all the way down, and close from anywhere
 * in them.
 */
export function HeldKind({ state, y, under, hidden, onClose }: { state: MenuState; y: SharedValue<number>; /** Where the header ends. */ under: number; /** While the menu is searched there are no kinds. */ hidden: boolean; onClose: (top: number) => void }) {
  const look = useLook();
  const { spans, kinds, toggle } = state;
  const [name, setName] = useState<string | null>(null);
  const end = useSharedValue(0);
  useAnimatedReaction(
    () => {
      const at = y.value + under;
      const now = spans.value.find((s) => at > s.top + 1 && at < s.end);
      return now ? { name: now.name, end: now.end } : null;
    },
    (now, was) => {
      if (now) end.value = now.end;
      if (now?.name !== was?.name) runOnJS(setName)(now?.name ?? null);
    },
    [under]
  );
  // The next kind pushes it up and out as it arrives.
  const pushed = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(0, end.value - KIND_LINE - (y.value + under)) }] }), [under]);
  const kind = name ? kinds.find((k) => k.name === name) : undefined;
  if (!kind || hidden || !state.open.has(kind.name) || state.plain) return null;
  return (
    <Animated.View style={[{ position: "absolute", zIndex: 2, left: 0, right: 0, top: under, backgroundColor: look.colors.background }, pushed]}>
      <KindLine
        kind={kind}
        open
        onPress={() => {
          void Haptics.selectionAsync();
          const top = spans.value.find((s) => s.name === kind.name)?.top;
          toggle(kind.name);
          // Back to its own line, which is now one among the others.
          if (top != null) onClose(top);
        }}
      />
    </Animated.View>
  );
}

/* ── what a place with no photo is introduced by ──────────────────────── */

/** The dishes written across the top of a place with no photo: short ones, and a little of each kind. */
export function menuWords(kinds: Kind[]): string[] {
  const rows = kinds
    .filter((k) => !/^(Extras|Sides|Soft drinks|Shisha|For kids|Most recommended)$/.test(k.name))
    .slice(0, 9)
    .map((k) =>
      k.items
        .map((m) => calmName(m.name).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s*[-–:,].*$/, "").trim())
        .filter((w) => w.length >= 4 && w.length <= 22 && !/\d/.test(w))
    );
  const out: string[] = [];
  const begun = new Set<string>();
  for (let i = 0; i < 12 && out.length < 21; i++)
    for (const row of rows) {
      const w = row[i];
      // "Chicken Wings", "Chicken Burger", "Chicken Salad": one of them is enough.
      const start = w ? fold(w.split(" ")[0]) : "";
      if (!w || begun.has(start)) continue;
      begun.add(start);
      out.push(w);
    }
  return out;
}
