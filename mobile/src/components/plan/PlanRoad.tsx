import { memo, useState } from "react";
import { ActivityIndicator, Pressable, Text as RNText, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Symbol } from "../Symbol";
import { PressScale } from "../motion";
import { BUTTON, EDGE, RoundAction } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";

/*
 * Under the stops (owner, 1 Jan 2027, of three pictures shown to them): every
 * time of the outing on one road, with a car on it that goes along under the
 * finger, and the total at the end of it, which is the whole plan. Tapping a
 * time goes there.
 */

export const ROAD = 60;
const LINE = 42;
const CAR = 25;

export interface RoadStop {
  label: string;
  /** As it is said aloud: "Stop 2, Arena 233, 7:05 pm". */
  aloud: string;
  /** Written in red: the total, once it is over what they said. */
  over?: boolean;
}

export const PlanRoad = memo(function PlanRoad({ stops, at, here, onGo }: { stops: RoadStop[]; /** How far along, 0 at the first stop. */ at: SharedValue<number>; here: number; onGo: (i: number) => void }) {
  const look = useLook();
  const c = look.colors;
  const [middles, setMiddles] = useState<Record<number, number>>({});
  const xs = stops.map((_, i) => middles[i]);
  const known = xs.every((x) => x !== undefined);
  const size = stops.length > 5 ? 14.5 : 16;

  const along = stops.map((_, i) => i);
  const car = useAnimatedStyle(() => {
    if (!known) return { opacity: 0, transform: [{ translateX: 0 }] };
    const x = xs.length > 1 ? interpolate(at.value, along, xs as number[], Extrapolation.CLAMP) : (xs[0] as number);
    return { opacity: 1, transform: [{ translateX: x - CAR / 2 }] };
  }, [known, xs.join()]);
  const gone = useAnimatedStyle(() => {
    if (!known || xs.length < 2) return { width: 0 };
    return { width: Math.max(0, interpolate(at.value, along, xs as number[], Extrapolation.CLAMP) - (xs[0] as number)) };
  }, [known, xs.join()]);

  return (
    <View style={{ height: ROAD, backgroundColor: c.background }}>
      <View pointerEvents="none" style={{ position: "absolute", left: EDGE, right: EDGE, top: LINE, height: 3, borderRadius: 2, backgroundColor: c.backgroundSelected }} />
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: xs[0] ?? EDGE, top: LINE, height: 3, borderRadius: 2, backgroundColor: c.accent }, gone]} />
      {known ? xs.map((x, i) => <View key={i} pointerEvents="none" style={{ position: "absolute", left: (x as number) - 4, top: LINE - 2.5, width: 8, height: 8, borderRadius: 4, backgroundColor: c.borderStrong }} />) : null}
      <View style={{ position: "absolute", left: EDGE, right: EDGE, top: 0, bottom: 0, flexDirection: "row", justifyContent: "space-between" }}>
        {stops.map((s, i) => (
          <Pressable
            key={i}
            accessibilityRole="tab"
            accessibilityState={{ selected: here === i }}
            accessibilityLabel={s.aloud}
            hitSlop={{ left: 8, right: 8 }}
            onPress={() => {
              if (here !== i) void Haptics.selectionAsync();
              onGo(i);
            }}
            onLayout={(e) => {
              const x = EDGE + e.nativeEvent.layout.x + e.nativeEvent.layout.width / 2;
              setMiddles((was) => (Math.abs((was[i] ?? -99) - x) < 0.5 ? was : { ...was, [i]: x }));
            }}
            style={{ height: ROAD, paddingTop: 8 }}
          >
            <Label i={i} at={at} size={size} text={s.label} on={s.over ? c.danger : c.text} off={s.over ? c.danger : c.textSecondary} />
          </Pressable>
        ))}
      </View>
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", left: 0, top: LINE + 1.5 - CAR / 2 - 3, width: CAR + 6, height: CAR + 6, marginLeft: -3, borderRadius: (CAR + 6) / 2, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }, car]}
      >
        <View style={{ width: CAR, height: CAR, borderRadius: CAR / 2, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
          <Symbol name="car.fill" size={14} color={c.textOnBrand} />
        </View>
      </Animated.View>
    </View>
  );
});

/** Bold where the car is, and plain away from it. Both are there and only how much of each is seen changes, so nothing moves. */
function Label({ i, at, size, text, on, off }: { i: number; at: SharedValue<number>; size: number; text: string; on: string; off: string }) {
  const bold = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(at.value - i), [0.25, 0.75], [1, 0], Extrapolation.CLAMP) }), [i]);
  const plain = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(at.value - i), [0.25, 0.75], [0, 1], Extrapolation.CLAMP) }), [i]);
  return (
    <>
      <Animated.View style={bold}>
        <RNText allowFontScaling={false} numberOfLines={1} style={{ fontFamily: "Figtree_700Bold", fontSize: size, lineHeight: 20, color: on, fontVariant: ["tabular-nums"] }}>
          {text}
        </RNText>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: -6, right: -6, top: 8 }, plain]}>
        <RNText allowFontScaling={false} numberOfLines={1} style={{ fontFamily: "Figtree_600SemiBold", fontSize: size, lineHeight: 20, color: off, textAlign: "center", fontVariant: ["tabular-nums"] }}>
          {text}
        </RNText>
      </Animated.View>
    </>
  );
}

/**
 * What is always at the foot: send it, as a surprise, and by mail. A plan just
 * made is saved first (2 Jan 2027, when the page before it that did that came
 * out): saving is the one big button until it is done, and sending is beside it.
 */
export function PlanFoot({
  bottom,
  title,
  sub,
  saving,
  surprise,
  onSave,
  onSend,
  onSurprise,
  onMail,
}: {
  /** What the phone keeps clear at the foot. */
  bottom: number;
  title: string;
  sub: string;
  saving: boolean;
  /** Null when there is nobody signed in to have it. */
  surprise: boolean | null;
  /** Given while it is not saved yet. */
  onSave: (() => void) | null;
  onSend: () => void;
  onSurprise: () => void;
  onMail: () => void;
}) {
  const look = useLook();
  const c = look.colors;
  const main = onSave ? { icon: "bookmark" as const, title: "Save plan", sub: null, onPress: onSave } : { icon: "square.and.arrow.up" as const, title, sub, onPress: onSend };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 9, paddingHorizontal: EDGE, paddingBottom: bottom, backgroundColor: c.background }}>
      <View style={{ flex: 1 }}>
        <PressScale
          to={0.97}
          accessibilityRole="button"
          accessibilityLabel={main.sub ? `${main.title}. ${main.sub}.` : main.title}
          accessibilityState={{ busy: saving, disabled: saving }}
          disabled={saving}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            main.onPress();
          }}
          style={{ height: BUTTON, borderRadius: BUTTON / 2, backgroundColor: look.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11, paddingHorizontal: 12 }}
        >
          {saving ? (
            <ActivityIndicator color={look.onPrimary} />
          ) : (
            <>
              <Symbol name={main.icon} size={19} weight="semibold" color={look.onPrimary} />
              <View style={{ flexShrink: 1 }}>
                <RNText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_700Bold", fontSize: main.sub ? 16.5 : 17, lineHeight: main.sub ? 20 : 22, color: look.onPrimary }}>
                  {main.title}
                </RNText>
                {main.sub ? (
                  <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_600SemiBold", fontSize: 12.5, lineHeight: 15, color: look.onPrimary, opacity: 0.74 }}>
                    {main.sub}
                  </RNText>
                ) : null}
              </View>
            </>
          )}
        </PressScale>
      </View>
      {onSave ? <RoundAction action={{ key: "send", icon: "square.and.arrow.up", label: title, onPress: onSend }} busy={saving} fill={c.backgroundSelected} ink={c.text} /> : null}
      {surprise === null || onSave ? null : (
        <RoundAction
          on={surprise}
          action={{ key: "surprise", icon: surprise ? "gift.fill" : "gift", label: "Surprise mode: they see the first stop only, and each next one when it is time to leave for it", onPress: onSurprise }}
          fill={surprise ? c.accent : c.backgroundSelected}
          ink={surprise ? c.textOnBrand : c.text}
        />
      )}
      {onSave ? null : <RoundAction action={{ key: "mail", icon: "envelope", label: "Email the plan", onPress: onMail }} fill={c.backgroundSelected} ink={c.text} />}
    </View>
  );
}
