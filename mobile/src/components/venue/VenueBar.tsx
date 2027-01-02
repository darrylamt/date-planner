import { useState } from "react";
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { SymbolViewProps } from "expo-symbols";
import { router } from "expo-router";
import { Body } from "../look";
import { closeOrHome } from "../HomeBack";
import { Symbol } from "../Symbol";
import { MainButton, PhotoBars, RoundAction, type TopAction, type TopShape } from "./VenueTop";
import { useLook } from "../../lib/appearance";
import { smallPicture } from "../../lib/smallPicture";

/*
 * What stays on the screen while a place's page goes by: back, star and
 * share, written on the photo until the name has gone up, and then in a slim
 * header with the name in it; and at the foot, the photo's own buttons once
 * those have gone. An event's page and a film's have the same header
 * (happening/).
 */

/** Under the phone's own clock. */
export const BAR = 44;

export interface Icon {
  name: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  color?: string;
  /** Behind it while it is on. */
  disc?: string;
}

export function IconButton({ icon, color, shadow }: { icon: Icon; color: string; shadow?: ViewStyle }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={icon.label} onPress={icon.onPress} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.55 : 1 })}>
      {icon.disc ? <View style={{ position: "absolute", width: 36, height: 36, borderRadius: 18, backgroundColor: icon.disc }} /> : null}
      <View style={shadow}>
        <Symbol name={icon.name} size={21} weight="medium" color={icon.color ?? color} />
      </View>
    </Pressable>
  );
}

/** Whether the page has gone past a point, told once each time it does. */
export function usePast(y: SharedValue<number>, point: number): boolean {
  const [past, setPast] = useState(false);
  useAnimatedReaction(
    () => y.value > point,
    (now, was) => {
      if (now !== was) runOnJS(setPast)(now);
    },
    [point]
  );
  return past;
}

/** Where the header has come in, from the top of the page: as the last of the name reaches it. */
export const barAt = (shape: Pick<TopShape, "name">, top: number) => Math.max(1, shape.name - top - BAR - 8);

export function VenueBar({
  past,
  shape,
  from,
  top,
  width,
  y,
  x,
  name,
  photo,
  photos,
  field = !photo,
  ink,
  starred,
  onStar,
  starOver = true,
  onShare,
}: {
  /** The header is in, and the icons on the photo are out. */
  past: boolean;
  shape: Pick<TopShape, "name">;
  /** Where its ground comes in, when that is before the name has gone: an event has lines over its name, and they would run under the icons. */
  from?: number;
  top: number;
  width: number;
  y: SharedValue<number>;
  x: SharedValue<number>;
  name: string;
  /** Shown small beside the name, once the header is in. */
  photo: string | null;
  photos: number;
  /** The icons are on a colour and not on a photo: an event's poster has one round it. */
  field?: boolean;
  /** What the icons are written in over the photo, or over the field of a place with none. */
  ink: string;
  starred: boolean;
  /** Null where there is nothing to star. */
  onStar: (() => void) | null;
  /** Left off the picture where the page has a button for it. */
  starOver?: boolean;
  onShare: () => void;
}) {
  const look = useLook();
  const c = look.colors;
  const at = barAt(shape, top);
  const ground = from ?? at;
  const over = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [ground - 28, ground - 8], [1, 0], Extrapolation.CLAMP) }), [ground]);
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [ground - 28, ground], [0, 1], Extrapolation.CLAMP) }), [ground]);
  const named = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [at - 28, at], [0, 1], Extrapolation.CLAMP) }), [at]);

  const back: Icon = { name: "chevron.left", label: router.canGoBack() ? "Back" : "Home", onPress: closeOrHome };
  const star = (on: string): Icon => ({ name: starred ? "star.fill" : "star", label: starred ? "Unstar" : "Star", onPress: () => onStar?.(), color: starred ? on : undefined });
  const share: Icon = { name: "square.and.arrow.up", label: "Share", onPress: onShare };
  const shadow: ViewStyle | undefined = !field ? { shadowColor: "#000000", shadowOpacity: 0.55, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : undefined;
  const bars = photos > 1;
  return (
    <>
      <Animated.View
        pointerEvents={past ? "none" : "box-none"}
        accessibilityElementsHidden={past}
        importantForAccessibility={past ? "no-hide-descendants" : "auto"}
        style={[{ position: "absolute", zIndex: 3, left: 0, right: 0, top: 0, paddingTop: top + 3 }, over]}
      >
        <PhotoBars count={photos} x={x} width={width} />
        <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", paddingLeft: 6, paddingRight: 9, marginTop: bars ? 2 : -6 }}>
          <IconButton icon={back} color={ink} shadow={shadow} />
          <View pointerEvents="none" style={{ flex: 1 }} />
          {/* Gold on a photo in every look. On a field of its own colour a star turns solid, which Android's stars do not: there it has a disc behind it. */}
          {onStar && starOver ? <IconButton icon={{ ...star(!field ? "#F2C14E" : ink), disc: starred && field && Platform.OS === "android" ? "rgba(128, 128, 128, 0.35)" : undefined }} color={ink} shadow={shadow} /> : null}
          <IconButton icon={share} color={ink} shadow={shadow} />
        </View>
      </Animated.View>

      <Animated.View
        pointerEvents={past ? "auto" : "none"}
        accessibilityElementsHidden={!past}
        importantForAccessibility={past ? "auto" : "no-hide-descendants"}
        style={[{ position: "absolute", zIndex: 3, left: 0, right: 0, top: 0, paddingTop: top, height: top + BAR, backgroundColor: c.background, flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: 9 }, bar]}
      >
        <IconButton icon={back} color={c.text} />
        <Animated.View style={[{ flex: 1, flexDirection: "row", alignItems: "center" }, named]}>
          {photo ? <Image source={{ uri: smallPicture(photo, 128) }} style={{ width: 30, height: 30, borderRadius: 9, marginRight: 10, backgroundColor: c.skeleton }} contentFit="cover" /> : null}
          <Body size={17} weight="700" numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </Body>
        </Animated.View>
        {onStar ? <IconButton icon={star(c.accent)} color={c.text} /> : null}
        <IconButton icon={share} color={c.text} />
      </Animated.View>
    </>
  );
}

/** The photo's own buttons again, once they have gone under the header. */
export function VenueFoot({ shape, top, bottom, y, main, others, hidden }: { shape: TopShape; top: number; /** The phone's own strip at the foot. */ bottom: number; y: SharedValue<number>; main: TopAction | null; others: TopAction[]; hidden: boolean }) {
  const look = useLook();
  const c = look.colors;
  const gone = shape.buttons - top - BAR;
  const past = usePast(y, gone - 20) && !hidden;
  const comes = useAnimatedStyle(() => {
    const p = hidden ? 0 : interpolate(y.value, [gone - 44, gone], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 26 }] };
  }, [gone, hidden]);
  if (!main) return null;
  const rest = Math.max(bottom, 16);
  return (
    <Animated.View
      pointerEvents={past ? "box-none" : "none"}
      accessibilityElementsHidden={!past}
      importantForAccessibility={past ? "auto" : "no-hide-descendants"}
      style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: rest + 54 + 58, justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: rest }, comes]}
    >
      <LinearGradient pointerEvents="none" colors={[`${c.background}00`, c.background]} locations={[0, 0.62]} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <MainButton action={main} fill={look.primary} ink={look.onPrimary} />
        {others.slice(0, 2).map((a) => (
          <RoundAction key={a.key} action={a} fill={c.backgroundSelected} ink={c.text} />
        ))}
      </View>
    </Animated.View>
  );
}
