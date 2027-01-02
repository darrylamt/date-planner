import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from "react-native-reanimated";
import Svg, { Circle, Rect } from "react-native-svg";
import * as Haptics from "expo-haptics";
import type { SymbolViewProps } from "expo-symbols";
import { Symbol } from "../Symbol";
import { useReducedMotion } from "../motion";
import { Body } from "../look";

/*
 * A stop's lesser actions (owner, 2 Nov 2026: "instead of only the 3 dots,
 * maybe it should be morphing into different icons of what it holds"). The
 * button shows what is inside, one icon at a time, and opens into a row in
 * place rather than a sheet from the bottom of the screen.
 */

export type MoreItem = {
  key: string;
  label: string;
  icon: SymbolViewProps["name"] | "instagram";
  onPress: () => void;
};

/** Instagram's mark, which SF Symbols does not carry: a rounded square, a ring and a dot. */
export function InstagramGlyph({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="3" width="18" height="18" rx="5.5" stroke={color} strokeWidth={2} fill="none" />
      <Circle cx="12" cy="12" r="4.2" stroke={color} strokeWidth={2} fill="none" />
      <Circle cx="17.3" cy="6.7" r="1.3" fill={color} />
    </Svg>
  );
}

function ItemIcon({ item, size, color }: { item: MoreItem; size: number; color: string }) {
  return item.icon === "instagram" ? <InstagramGlyph size={size} color={color} /> : <Symbol name={item.icon} size={size} color={color} />;
}

/** The round button: it turns through the icons of what it holds. */
export function MorphButton({ items, onPress, size, fill, edge, ink }: { items: MoreItem[]; onPress: () => void; size: number; fill: string; edge?: string; ink: string }) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced || items.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % items.length), 1800);
    return () => clearInterval(t);
  }, [reduced, items.length]);
  const item = items[i % Math.max(1, items.length)];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`More: ${items.map((x) => x.label).join(", ")}`}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      hitSlop={{ top: 4, bottom: 4, left: 3, right: 3 }}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fill,
        borderWidth: edge ? StyleSheet.hairlineWidth * 2 : 0,
        borderColor: edge,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      {reduced || !item ? (
        <Symbol name="ellipsis" size={21} color={ink} />
      ) : (
        <Animated.View key={item.key} entering={ZoomIn.duration(260)} exiting={ZoomOut.duration(180)}>
          <ItemIcon item={item} size={21} color={ink} />
        </Animated.View>
      )}
    </Pressable>
  );
}

const ROUND = 45;

/** What the button opens into, in place: each action as a round button with its name, and a way to fold it back. */
export function MoreRow({ items, onClose, fill, edge, ink, onInk }: { items: MoreItem[]; onClose: () => void; fill: string; edge?: string; /** What they are written in, and what is written on that. */ ink: string; onInk: string }) {
  const one = (key: string, label: string, n: number, press: () => void, back: string, icon: ReactNode) => (
    <Animated.View key={key} entering={ZoomIn.delay(40 * n).duration(240)} style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={press}
        style={({ pressed }) => ({ width: ROUND, height: ROUND, borderRadius: ROUND / 2, backgroundColor: back, borderWidth: edge && back === fill ? StyleSheet.hairlineWidth * 2 : 0, borderColor: edge, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        {icon}
      </Pressable>
      <Body size={12} weight="600" center numberOfLines={1} color={ink} style={{ lineHeight: 15 }}>
        {label}
      </Body>
    </Animated.View>
  );
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} style={{ flexDirection: "row" }}>
      {items.map((item, n) =>
        one(
          item.key,
          item.label,
          n,
          () => {
            void Haptics.selectionAsync();
            onClose();
            item.onPress();
          },
          fill,
          <ItemIcon item={item} size={20} color={ink} />
        )
      )}
      {one("close", "Close", items.length, onClose, ink, <Symbol name="xmark" size={16} weight="bold" color={onInk} />)}
    </Animated.View>
  );
}
