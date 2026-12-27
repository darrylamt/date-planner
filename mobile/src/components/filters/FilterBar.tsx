import { useEffect, useRef } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Text } from "../Text";
import { Symbol, type SymbolProps } from "../Symbol";
import { GUTTER, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useLook } from "../../lib/appearance";

export interface QuickChoice {
  id: string;
  label: string;
  on: boolean;
  /** Nothing left under it, with everything else picked. */
  none: boolean;
}

/**
 * The search box with the filters in it, and one row under it (owner, 27 Dec 2026). Events and Movies had two rows of
 * chips sliding sideways above the first thing on the page, and Venues had one, with no way to ask for an area.
 *
 * The row begins with the question a list turns on (where; which kind; which cinema), and wears its answer. Then the
 * choices most people make, always in the same places: a chip that jumps to the front when it is tapped is a chip that
 * has to be found again. Everything else is behind the button in the search box, with the number that are on.
 */
export function FilterBar({
  query,
  onQuery,
  hint,
  label,
  on,
  onOpen,
  lead,
  quick,
  onQuick,
}: {
  query: string;
  onQuery: (q: string) => void;
  hint: string;
  /** What the search box is called, read aloud. */
  label: string;
  /** How many filters are on. */
  on: number;
  onOpen: () => void;
  lead: { text: string; on: boolean; icon: SymbolProps["name"]; title: string; onPress: () => void };
  quick: QuickChoice[];
  onQuick: (id: string) => void;
}) {
  const c = useTheme();
  const look = useLook();
  const row = useRef<ScrollView>(null);
  const seen = useRef({ x: 0, width: 0, at: new Map<string, { x: number; width: number }>() });
  const mine = quick.find((q) => q.on)?.id;
  // Another list (Events, then Things to do), and the row begins at its beginning, with the first question in sight.
  useEffect(() => {
    seen.current.x = 0;
    row.current?.scrollTo({ x: 0, animated: false });
  }, [hint]);
  // Picked in the sheet, it can be past the end of the row, and the row then looks as if nothing was.
  useEffect(() => {
    const s = seen.current;
    const chip = mine ? s.at.get(mine) : undefined;
    if (chip && s.width && (chip.x < s.x || chip.x + chip.width > s.x + s.width)) row.current?.scrollTo({ x: Math.max(0, chip.x - s.width / 2 + chip.width / 2), animated: true });
  }, [mine]);

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          marginHorizontal: GUTTER,
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          height: 50,
          paddingLeft: space.lg,
          paddingRight: 5,
          borderRadius: 25,
          backgroundColor: look.tile,
          borderWidth: 1,
          borderColor: look.tileEdge,
        }}
      >
        <Symbol name="magnifyingglass" size={16} color={c.textSecondary} />
        <TextInput
          value={query}
          onChangeText={onQuery}
          placeholder={hint}
          placeholderTextColor={c.textSecondary}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel={label}
          style={{ flex: 1, alignSelf: "stretch", padding: 0, color: c.text, fontSize: 17 }}
        />
        {/* iPhones have their own cross in the box while it is typed in. */}
        {query && Platform.OS !== "ios" ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" hitSlop={10} onPress={() => onQuery("")} style={{ padding: 4 }}>
            <Symbol name="xmark.circle.fill" size={17} color={c.textTertiary} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={on ? `Filters, ${on} on` : "Filters"}
          hitSlop={8}
          onPress={onOpen}
          style={({ pressed }) => ({
            height: 38,
            minWidth: 38,
            paddingHorizontal: on ? 12 : 0,
            borderRadius: 19,
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: on ? look.primary : c.backgroundSelected,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Symbol name="slider.horizontal.3" size={17} color={on ? look.onPrimary : c.text} />
          {on ? (
            <Text variant="subheadline" weight="700" tabular style={{ color: look.onPrimary }}>
              {on}
            </Text>
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        ref={row}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => {
          seen.current.x = e.nativeEvent.contentOffset.x;
        }}
        onLayout={(e) => {
          seen.current.width = e.nativeEvent.layout.width;
        }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, alignItems: "center" }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${lead.title} ${lead.text}`}
          accessibilityHint="Opens the choices"
          onPress={lead.onPress}
          style={({ pressed }) => ({
            height: 38,
            maxWidth: 200,
            paddingLeft: 13,
            paddingRight: 11,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            borderRadius: 19,
            backgroundColor: lead.on ? look.primary : look.tile,
            borderWidth: 1,
            borderColor: lead.on ? look.primary : look.tileEdge,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Symbol name={lead.icon} size={14} color={lead.on ? look.onPrimary : c.text} />
          <Text variant="footnote" weight="700" numberOfLines={1} style={{ flexShrink: 1, color: lead.on ? look.onPrimary : c.text }}>
            {lead.text}
          </Text>
          <Symbol name="chevron.down" size={10} weight="bold" color={lead.on ? look.onPrimary : c.textSecondary} />
        </Pressable>
        <View style={{ width: 1, height: 20, backgroundColor: c.border }} />
        {quick.map((q) => (
          <Pressable
            key={q.id}
            onPress={() => onQuick(q.id)}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              seen.current.at.set(q.id, { x, width });
            }}
            disabled={q.none && !q.on}
            accessibilityRole="button"
            accessibilityLabel={q.label}
            accessibilityState={{ selected: q.on, disabled: q.none && !q.on }}
            style={({ pressed }) => ({
              height: 38,
              paddingHorizontal: 15,
              justifyContent: "center",
              borderRadius: 19,
              backgroundColor: q.on ? look.primary : "transparent",
              borderWidth: 1,
              borderColor: q.on ? look.primary : look.tileEdge,
              opacity: q.none && !q.on ? 0.4 : pressed ? 0.7 : 1,
            })}
          >
            <Text variant="footnote" weight="600" style={{ color: q.on ? look.onPrimary : c.text }}>
              {q.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
