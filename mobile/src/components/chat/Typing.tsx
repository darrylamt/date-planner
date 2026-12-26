import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { Text } from "../Text";
import { useReducedMotion } from "../motion";
import { DurobotOrb } from "../redesign/DurobotOrb";
import { HAIRLINE, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";

/** The size of the face beside a run of messages, Durobot's or a person's. */
export const FACE = 30;

/**
 * Durobot typing: three dots in its own bubble, with what it is doing
 * underneath ("Checking menus"). It was a spinner and a line of grey text,
 * which read as the app loading rather than somebody answering. JS-driven,
 * like every animation here (native-driven ones stalled on the phone), and
 * still under Reduce Motion. In Durobot's own chat, and in a group.
 */
export function TypingBubble({ status }: { status: string }) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1100, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [reduced, t]);
  const dot = (i: number) => ({
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: c.textSecondary,
    opacity: reduced
      ? 0.6
      : t.interpolate({
          inputRange: [0, 0.2 + i * 0.15, 0.45 + i * 0.15, 1],
          outputRange: [0.25, 0.9, 0.25, 0.25],
          extrapolate: "clamp",
        }),
  });
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm, marginBottom: space.md }}>
      <DurobotOrb size={FACE} thinking />
      <View style={{ gap: 4 }}>
        <View
          accessibilityLabel={`${status}`}
          style={{
            flexDirection: "row",
            gap: 5,
            alignSelf: "flex-start",
            paddingHorizontal: space.md + 2,
            paddingVertical: space.md,
            backgroundColor: c.backgroundElement,
            borderWidth: HAIRLINE,
            borderColor: c.border,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
          }}
        >
          {[0, 1, 2].map((i) => (
            <Animated.View key={i} style={dot(i)} />
          ))}
        </View>
        <Text variant="caption1" tone="tertiary">
          {status}…
        </Text>
      </View>
    </View>
  );
}

/** "Today", "Yesterday" or "Mon 19 Oct", between days in a long conversation. */
export function DayDivider({ iso }: { iso: string }) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const label = same(d, today)
    ? "Today"
    : same(d, y)
      ? "Yesterday"
      : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return (
    <Text variant="caption1" tone="tertiary" center style={{ marginVertical: space.md }}>
      {label}
    </Text>
  );
}
