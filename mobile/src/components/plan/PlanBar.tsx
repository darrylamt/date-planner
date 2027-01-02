import { useState } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, runOnJS, type SharedValue } from "react-native-reanimated";
import { router } from "expo-router";
import { Body } from "../look";
import { closeOrHome } from "../HomeBack";
import { Symbol } from "../Symbol";
import { BAR, IconButton } from "../venue/VenueBar";
import { useLook } from "../../lib/appearance";

/*
 * Over the top of a plan: the way out, and which day it is for. Written on
 * the photo, and once a stop has been scrolled up, in a slim header with that
 * stop's name in it, as on a place's own page.
 */

/** How much of the header is in: each stop's own share of it, as much as that stop is on the screen. */
export function useSolid(at: SharedValue<number>, solids: SharedValue<number[]>): SharedValue<number> {
  return useDerivedValue(() => {
    const all = solids.value;
    let sum = 0;
    for (let i = 0; i < all.length; i++) sum += Math.max(0, 1 - Math.abs(at.value - i)) * all[i];
    return Math.min(1, sum);
  });
}

/** Whether it is in, told once each time that changes. */
export function useIsSolid(solid: SharedValue<number>): boolean {
  const [is, set] = useState(false);
  useAnimatedReaction(
    () => solid.value > 0.5,
    (now, was) => {
      if (now !== was) runOnJS(set)(now);
    }
  );
  return is;
}

export function PlanBar({
  top,
  day,
  name,
  ink,
  shadowed,
  solid,
  past,
  fresh,
  answers,
  chip,
  onEdit,
  onClose,
  onAnswers,
}: {
  top: number;
  /** "Sat 2 January". */
  day: string;
  /** Of the stop on the screen, for when its own has gone up. */
  name: string;
  /** What it is written in over what is on the screen. */
  ink: string;
  /** It is over a photo. */
  shadowed: boolean;
  solid: SharedValue<number>;
  past: boolean;
  /** Just made: the way out is to Home, and where "back" would be is the way to change it (owner, 2 Dec 2026). */
  fresh: boolean;
  /** "Ama is in", when somebody it was sent to has answered. */
  answers: string | null;
  /** What that is written on, which is not the colour it is over. */
  chip: { bg: string; ink: string };
  onEdit: () => void;
  onClose: () => void;
  onAnswers: () => void;
}) {
  const look = useLook();
  const c = look.colors;
  const bar = useAnimatedStyle(() => ({ opacity: solid.value }));
  const over = useAnimatedStyle(() => ({ opacity: 1 - solid.value }));
  const shadow: ViewStyle | undefined = shadowed ? { shadowColor: "#000000", shadowOpacity: 0.55, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : undefined;
  const text = shadowed ? { textShadowColor: "rgba(0, 0, 0, 0.4)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } } : undefined;

  const row = (color: string, words: string, on: boolean) => (
    <View pointerEvents="box-none" style={{ height: BAR, flexDirection: "row", alignItems: "center", paddingHorizontal: 6 }}>
      <View pointerEvents="box-none" style={{ minWidth: 88, alignItems: "flex-start" }}>
        {fresh ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit my answers" onPress={onEdit} hitSlop={6} style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 3, paddingLeft: 11, paddingRight: 8, opacity: pressed ? 0.55 : 1 })}>
            <View style={on ? shadow : undefined}>
              <Symbol name="chevron.left" size={18} weight="semibold" color={color} />
            </View>
            <Body size={16} weight="700" color={color} style={on ? text : undefined}>
              Edit
            </Body>
          </Pressable>
        ) : (
          <IconButton icon={{ name: "chevron.left", label: router.canGoBack() ? "Back" : "Home", onPress: closeOrHome }} color={color} shadow={on ? shadow : undefined} />
        )}
      </View>
      <View pointerEvents="none" style={{ flex: 1 }}>
        <Body size={16} weight="700" color={color} center numberOfLines={1} style={on ? text : undefined}>
          {words}
        </Body>
      </View>
      <View pointerEvents="box-none" style={{ minWidth: 88, alignItems: "flex-end" }}>
        {fresh ? (
          <IconButton icon={{ name: "xmark", label: "Close", onPress: onClose }} color={color} shadow={on ? shadow : undefined} />
        ) : answers ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${answers}. Shows who has answered.`} onPress={onAnswers} hitSlop={8} style={({ pressed }) => ({ marginRight: 8, height: 30, maxWidth: 128, justifyContent: "center", paddingHorizontal: 11, borderRadius: 15, backgroundColor: on ? chip.bg : c.accent, opacity: pressed ? 0.7 : 1 })}>
            <Body size={13} weight="700" color={on ? chip.ink : c.textOnBrand} numberOfLines={1}>
              {answers}
            </Body>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  return (
    <>
      <Animated.View
        pointerEvents={past ? "none" : "box-none"}
        accessibilityElementsHidden={past}
        importantForAccessibility={past ? "no-hide-descendants" : "auto"}
        style={[{ position: "absolute", zIndex: 3, left: 0, right: 0, top: 0, paddingTop: top }, over]}
      >
        {row(ink, day, true)}
      </Animated.View>
      <Animated.View
        pointerEvents={past ? "auto" : "none"}
        accessibilityElementsHidden={!past}
        importantForAccessibility={past ? "auto" : "no-hide-descendants"}
        style={[{ position: "absolute", zIndex: 3, left: 0, right: 0, top: 0, paddingTop: top, backgroundColor: c.background }, bar]}
      >
        {row(c.text, name, false)}
      </Animated.View>
    </>
  );
}
