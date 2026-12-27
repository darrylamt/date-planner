import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { FlatList, Keyboard, Pressable, ScrollView, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Button } from "../Button";
import { Symbol, type SymbolProps } from "../Symbol";
import { FilterBar } from "./FilterBar";
import { FilterSheet } from "./FilterSheet";
import { GUTTER, HAIRLINE, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useLook } from "../../lib/appearance";
import { howMany, options, toggle, without, type Facet, type Picked } from "../../lib/filters";

type Cell<R> = { is: "bar" | "said" | "note" | "empty" } | { is: "row"; row: R };
/** The bar's place among the list's children: the first after what scrolls away above it. */
const PINNED = [1];

export interface Lead {
  /** The facets it asks about, the one it is named after first: an area before the town it is in. */
  keys: string[];
  /** What it says with nothing picked: "Anywhere". */
  any: string;
  /** What its sheet is headed: "Where?". */
  title: string;
  icon: SymbolProps["name"];
  /** Its sheet fills the screen. */
  tall?: boolean;
  /** Something of its own above the choices, and what the chip says while that is on: "Near me". */
  head?: (close: () => void) => ReactNode;
  says?: string | null;
}

/**
 * A list that can be searched and narrowed: Venues, Events, Things to do and Movies are all this one (owner, 27 Dec
 * 2026: "is there a better way to have the filters on the app?").
 *
 * The search box and the row of filters stay at the top of the screen while the list goes by under them. They used to
 * scroll away with the title, so changing your mind forty places down meant going all the way back up.
 *
 * One line under them says what is left and lets it go. It scrolls with the list, and is not there with nothing on.
 */
export function FilteredList<T, R>({
  top,
  inset = 0,
  bottom,
  query,
  onQuery,
  hint,
  label,
  items,
  ready,
  facets,
  quick,
  lead,
  picked,
  onPick,
  unit,
  found,
  line = found,
  also = false,
  start = "",
  onClear,
  sheetHead,
  note,
  rows,
  rowKey,
  renderRow,
  empty,
  foot,
}: {
  /** What scrolls away above the bar: a title, tabs. */
  top: ReactNode;
  /** Room for the status bar, on a screen with no header of its own. */
  inset?: number;
  bottom: number;
  query: string;
  onQuery: (q: string) => void;
  hint: string;
  label: string;
  /** Everything the words find, before any filter: the counts are of this. */
  items: T[];
  /** The list has been read, so a filter with nothing under it can say so. */
  ready: boolean;
  facets: Facet<T>[];
  /** The facet that is the row of chips. */
  quick: string;
  lead: Lead;
  picked: Picked;
  onPick: (p: Picked) => void;
  unit?: (x: T) => string;
  /** "57 places". */
  found: string;
  /** What the line under the bar says, when that is more than the count: "593 places, nearest first". */
  line?: string;
  /** Something else is on that is not a facet ("Near me"). */
  also?: boolean;
  /** What else makes it a different list, which starts at its beginning: the order, the tab. */
  start?: string;
  /** Everything let go. */
  onClear: () => void;
  /** Above the choices in the full sheet: the order. */
  sheetHead?: ReactNode;
  /** Said over the rows, about what they are: "Did you mean one of these?" */
  note?: string | null;
  rows: R[];
  rowKey: (r: R) => string;
  renderRow: (r: R) => ReactElement;
  /** In place of rows: loading, failed, nothing on. Left out: "nothing matches", with a way out. */
  empty?: ReactNode;
  foot?: ReactElement | null;
}) {
  const c = useTheme();
  const look = useLook();
  const list = useRef<FlatList<Cell<R>>>(null);
  const y = useRef(0);
  const above = useRef(0);
  // How tall the list is on the screen, with what scrolls away above the bar.
  const [reach, setReach] = useState({ view: 0, above: 0 });
  const [pinned, setPinned] = useState(false);
  const [sheet, setSheet] = useState<"all" | "lead" | null>(null);
  // Counted, so that a sheet opened again starts afresh.
  const [times, setTimes] = useState({ all: 0, lead: 0 });

  const on = howMany(facets, picked);
  const chips = facets.find((f) => f.key === quick)!;
  const leadFacets = facets.filter((f) => lead.keys.includes(f.key));
  const answered = lead.keys.find((k) => picked[k]?.length);
  const answers = answered ? picked[answered] : [];
  const leadText = answered
    ? `${facets.find((f) => f.key === answered)!.label(answers[0])}${answers.length > 1 ? ` +${answers.length - 1}` : ""}`
    : (lead.says ?? lead.any);
  // Picked in the sheet and nowhere to be seen in the row.
  const unseen = facets.filter((f) => f.key !== quick && !lead.keys.includes(f.key)).flatMap((f) => (picked[f.key] ?? []).map((id) => ({ f, id })));
  const narrowed = on > 0 || also;

  /** A different list starts at its beginning, with the bar still where it was. */
  useEffect(() => {
    if (y.current > above.current) list.current?.scrollToOffset({ offset: above.current, animated: false });
  }, [picked, query, start]);

  const change = (p: Picked) => {
    void Haptics.selectionAsync();
    onPick(p);
  };
  const clear = () => {
    void Haptics.selectionAsync();
    onClear();
  };
  const open = (which: "all" | "lead") => {
    Keyboard.dismiss();
    setTimes((t) => ({ ...t, [which]: t[which] + 1 }));
    setSheet(which);
  };
  /** One answer is the whole of the question, so the sheet has done its job. */
  const answer = (p: Picked) => {
    change(p);
    if (leadFacets.length === 1 && leadFacets[0].single && p[leadFacets[0].key]?.length) setSheet(null);
  };

  const cells = useMemo<Cell<R>[]>(
    () => [{ is: "bar" }, ...(narrowed ? [{ is: "said" } as const] : []), ...(note && rows.length ? [{ is: "note" } as const] : []), ...(rows.length ? rows.map((row): Cell<R> => ({ is: "row", row })) : [{ is: "empty" } as const])],
    [rows, narrowed, note]
  );

  const bar = (
    <View style={{ backgroundColor: c.background, paddingTop: space.sm, paddingBottom: 10, borderBottomWidth: HAIRLINE, borderBottomColor: pinned ? c.border : "transparent" }}>
      <FilterBar
        query={query}
        onQuery={onQuery}
        hint={hint}
        label={label}
        on={on}
        onOpen={() => open("all")}
        lead={{ text: leadText, on: Boolean(answered || lead.says), icon: lead.icon, title: lead.title, onPress: () => open("lead") }}
        quick={options(items, facets, chips, picked, unit).map((o) => ({ id: o.id, label: o.label, on: o.on, none: ready && o.count === 0 }))}
        onQuick={(id) => change(toggle(chips, picked, id))}
      />
    </View>
  );

  const said = (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 40, paddingTop: 4 }}>
      <ScrollView
        horizontal
        style={{ flex: 1 }}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingLeft: GUTTER, paddingRight: space.sm, gap: space.sm, alignItems: "center" }}
      >
        <Text variant="subheadline" weight="600" accessibilityLiveRegion="polite">
          {line}
        </Text>
        {unseen.map(({ f, id }) => (
          <Pressable
            key={`${f.key}:${id}`}
            accessibilityRole="button"
            accessibilityLabel={`Take off ${f.label(id)}`}
            hitSlop={6}
            onPress={() => change(toggle(f, picked, id))}
            style={({ pressed }) => ({
              height: 30,
              paddingLeft: 11,
              paddingRight: 9,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: 15,
              backgroundColor: look.tile,
              borderWidth: 1,
              borderColor: look.tileEdge,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="footnote" weight="600">
              {f.label(id)}
            </Text>
            <Symbol name="xmark" size={9} weight="bold" color={c.textSecondary} />
          </Pressable>
        ))}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Clear the filters" hitSlop={10} onPress={clear} style={{ paddingLeft: space.sm, paddingRight: GUTTER }}>
        <Text variant="subheadline" tone="tint" weight="600">
          Clear
        </Text>
      </Pressable>
    </View>
  );

  const noted = (
    <Text variant="subheadline" tone="secondary" style={{ paddingHorizontal: GUTTER, paddingTop: 6, paddingBottom: space.sm }}>
      {note}
    </Text>
  );

  const nothing = empty ?? (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: space.xl, gap: space.md, alignItems: "flex-start" }}>
      <Text variant="body" tone="secondary">
        {!on ? `Nothing matches “${query.trim()}”.` : query.trim() ? `Nothing matches “${query.trim()}” with those filters on.` : "Nothing matches all of that."}
      </Text>
      {on ? <Button title="Clear the filters" kind="tinted" size="medium" onPress={clear} /> : null}
    </View>
  );

  const sheets = { items, facets, picked, unit, found };
  return (
    <View style={{ flex: 1, paddingTop: inset, backgroundColor: c.background }}>
      {/* First in the view: the tab bar looks for the list there, to know when it is being scrolled. */}
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        data={cells}
        keyExtractor={(x) => (x.is === "row" ? rowKey(x.row) : x.is)}
        renderItem={({ item: x }) => (x.is === "row" ? renderRow(x.row) : x.is === "bar" ? bar : x.is === "said" ? said : x.is === "note" ? noted : <>{nothing}</>)}
        ListHeaderComponent={
          <View
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              above.current = h;
              setReach((r) => (r.above === h ? r : { ...r, above: h }));
            }}
          >
            {top}
          </View>
        }
        stickyHeaderIndices={PINNED}
        onScroll={(e) => {
          y.current = e.nativeEvent.contentOffset.y;
          const now = y.current > above.current;
          if (now !== pinned) setPinned(now);
        }}
        scrollEventThrottle={16}
        ListFooterComponent={rows.length ? foot : null}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setReach((r) => (r.view === h ? r : { ...r, view: h }));
        }}
        /*
         * Always long enough to have the title out of the way. Left to its own height, a list cut down to one row
         * springs back to the top, and the chip that was about to be tapped is somewhere else.
         */
        contentContainerStyle={{ paddingBottom: bottom, minHeight: reach.view ? reach.view + reach.above : undefined }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      />
      <FilterSheet
        {...sheets}
        visible={sheet === "all"}
        opening={times.all}
        onClose={() => setSheet(null)}
        title="Filters"
        tall
        show={facets.map((f) => f.key)}
        onPick={change}
        onClear={narrowed ? clear : undefined}
        head={sheetHead}
      />
      <FilterSheet
        {...sheets}
        visible={sheet === "lead"}
        opening={times.lead}
        onClose={() => setSheet(null)}
        title={lead.title}
        tall={lead.tall}
        show={lead.keys}
        onPick={answer}
        onClear={answered ? () => change(without(picked, lead.keys)) : undefined}
        head={lead.head?.(() => setSheet(null))}
      />
    </View>
  );
}
