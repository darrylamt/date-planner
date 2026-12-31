import { useEffect, useState } from "react";
import { Animated, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { GUTTER, HAIRLINE, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";

/** Pinned at a time. The server keeps a group to the same number (src/lib/rooms.ts). */
export const PINS = 5;

/** A pinned message, as the bar says it. */
export interface PinnedLine {
  key: string;
  who: string;
  text: string;
}

/**
 * What is pinned, across the top of a chat (owner, 31 Dec 2026): a group's,
 * and somebody's own with Durobot. A tap goes to the message and brings up
 * the next pin, so a few taps go through them all. Holding it is the same as
 * holding the message.
 */
export function PinnedBar({ pins, onOpen, onHold }: { pins: PinnedLine[]; onOpen: (key: string) => void; onHold: (key: string) => void }) {
  const c = useTheme();
  const [at, setAt] = useState(0);
  // A new pin is the first of them, and the one to show.
  const newest = pins[0]?.key;
  useEffect(() => setAt(0), [newest]);
  if (!pins.length) return null;
  const i = Math.min(at, pins.length - 1);
  const pin = pins[i];
  const hold = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onHold(pin.key);
  };
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onOpen(pin.key);
        setAt((i + 1) % pins.length);
      }}
      onLongPress={hold}
      delayLongPress={280}
      accessibilityRole="button"
      accessibilityLabel={`Pinned${pins.length > 1 ? `, ${i + 1} of ${pins.length}` : ""}. ${pin.who}: ${pin.text}`}
      accessibilityHint="Goes to the message"
      accessibilityActions={[{ name: "longpress", label: "Message options" }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "longpress") hold();
      }}
      style={{ backgroundColor: c.backgroundElement, borderBottomWidth: HAIRLINE, borderBottomColor: c.border }}
    >
      {({ pressed }) => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, height: 52, paddingHorizontal: GUTTER, opacity: pressed ? 0.6 : 1 }}>
          {pins.length > 1 ? (
            // One mark for each, the newest at the bottom as it is in the chat.
            <View style={{ width: 3, height: 34, gap: 3, flexDirection: "column-reverse" }}>
              {pins.map((p, n) => (
                <View key={p.key} style={{ flex: 1, borderRadius: 2, backgroundColor: n === i ? c.accent : c.border }} />
              ))}
            </View>
          ) : null}
          <Symbol name="pin.fill" size={16} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text variant="caption1" tone="tint" weight="700" numberOfLines={1}>
              {pin.who}
            </Text>
            <Text variant="subheadline" numberOfLines={1}>
              {pin.text}
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** Colour behind a message that was just gone to, fading, so the eye finds it. `at` is when; nothing without it. */
export function Wash({ at }: { at?: number }) {
  const c = useTheme();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Not again for a row that was scrolled away and has come back.
    if (!at || Date.now() - at > 4000) return;
    v.setValue(1);
    const fade = Animated.timing(v, { toValue: 0, duration: 1400, delay: 900, useNativeDriver: false });
    fade.start();
    return () => fade.stop();
  }, [at, v]);
  return at ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: -GUTTER, right: -GUTTER, backgroundColor: c.accentSoft, opacity: v }} /> : null;
}
