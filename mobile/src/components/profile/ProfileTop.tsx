import { memo, useMemo, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text as RNText, View, type TextStyle, type ViewStyle } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { SymbolViewProps } from "expo-symbols";
import { router } from "expo-router";
import { closeOrHome } from "../HomeBack";
import { Body, KenteBand } from "../look";
import { PressScale, Rise } from "../motion";
import { Symbol } from "../Symbol";
import { BAR, IconButton, barAt, type Icon } from "../venue/VenueBar";
import { DARK, DUSK, EDGE, FIELD, MainButton, SHADOW, lineOf } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import { KENTE, type Look, type LookId } from "../../lib/looks";
import { TIGHT, letter, type Fitted } from "../../lib/nameFit";

/*
 * The top of somebody's own page (owner, 1 Jan 2027), in the language of a
 * place's: their photo with their name across it. Hardly anybody has given
 * one, so without it the page opens on the look's own colour with their
 * initial standing in it, as tall as the field.
 */

const PILL = 46;
const UNDER_NAME = 5;
const LINE = 21;
const OVER_PILLS = 18;
const FOOT = 22;

/* The display faces, in parts of their size: how far over the line they reach, and how tall a capital is. */
const UP: Record<LookId, number> = { kente: 0.93, night: 0.969, daylight: 1.005 };
const CAPITAL: Record<LookId, number> = { kente: 0.66, night: 0.728, daylight: 0.71 };

const between = (least: number, n: number, most: number) => Math.max(least, Math.min(most, n));

export interface MeShape {
  height: number;
  /** From the top down to the first word, and to the foot of the name. */
  words: number;
  name: number;
}

/** Where everything goes, worked out before any of it is drawn, so nothing moves once it is. */
export function meShape(fitted: Fitted | null, photo: boolean, button: number, screen: { width: number; height: number; top: number }): MeShape {
  const below = UNDER_NAME + LINE + OVER_PILLS + button + FOOT;
  const words = fitted ? fitted.lines * lineOf(fitted.size) : 0;
  // Tall enough for a name on two lines, so it does not grow while one is being typed, and for three on a small phone.
  const least = screen.top + BAR + 8 + words + below;
  const height = Math.round(Math.max(least, photo ? between(380, screen.width * 1.12, 490) : between(310, screen.height * 0.415, 372)));
  return { height, words: height - below - words, name: height - below };
}

/** Their initial, standing on the foot of the field and running off the side of it. */
function Initial({ ch, height, width, look }: { ch: string; height: number; width: number; look: Look }) {
  const size = Math.round((height * 0.96) / CAPITAL[look.id]);
  const wide = (letter(ch, look.id) / 1000) * size;
  return (
    <RNText
      accessibilityElementsHidden
      importantForAccessibility="no"
      allowFontScaling={false}
      numberOfLines={1}
      style={{ position: "absolute", left: width - wide * 0.86, top: height + 8 - UP[look.id] * size, width: wide * 1.3, fontFamily: look.display["800"], fontSize: size, color: FIELD[look.id].faint, includeFontPadding: false }}
    >
      {ch}
    </RNText>
  );
}

export interface Pill {
  key: string;
  icon?: SymbolViewProps["name"];
  label: string;
  /** Shown as its icon alone. */
  bare?: boolean;
  /** The loud one. */
  solid?: boolean;
  busy?: boolean;
  onPress: () => void;
}

function PillButton({ pill, photo, look }: { pill: Pill; photo: boolean; look: Look }) {
  const field = FIELD[look.id];
  const ink = photo ? "#FFFFFF" : pill.solid ? field.onButton : field.ink;
  const glass: ViewStyle = photo ? { backgroundColor: "rgba(255, 255, 255, 0.18)", borderWidth: StyleSheet.hairlineWidth * 2, borderColor: "rgba(255, 255, 255, 0.28)" } : { backgroundColor: pill.solid ? field.button : field.round };
  return (
    <PressScale
      to={0.95}
      accessibilityRole="button"
      accessibilityLabel={pill.label}
      accessibilityState={{ busy: pill.busy }}
      disabled={pill.busy}
      hitSlop={{ top: 4, bottom: 4, left: 3, right: 3 }}
      onPress={pill.onPress}
      style={[{ height: PILL, minWidth: PILL, borderRadius: PILL / 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: pill.bare ? 0 : 15 }, glass]}
    >
      {pill.busy ? <ActivityIndicator size="small" color={ink} /> : pill.icon ? <Symbol name={pill.icon} size={17} weight="semibold" color={ink} /> : null}
      {pill.bare ? null : (
        <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_700Bold", fontSize: 15, color: ink }}>
          {pill.label}
        </RNText>
      )}
    </PressScale>
  );
}

export const ProfileTop = memo(function ProfileTop({
  look,
  shape,
  width,
  name,
  fitted,
  line,
  ch,
  photo,
  pills,
  main,
  onName,
  y,
}: {
  look: Look;
  shape: MeShape;
  width: number;
  /** As it is said aloud. Null until it is known: the field waits with nothing on it. */
  name: string | null;
  fitted: Fitted | null;
  /** Under the name. */
  line: string;
  /** What stands in the field when there is no photo. */
  ch: string;
  photo: string | null;
  pills: Pill[];
  /** One wide button instead of them. */
  main: { icon: SymbolViewProps["name"]; label: string; onPress: () => void } | null;
  /** Tapped, the name opens to be changed. */
  onName?: () => void;
  /** How far the page has been scrolled. */
  y: SharedValue<number>;
}) {
  const light = look.id === "daylight";
  const field = FIELD[look.id];
  const dark = DARK[look.id];
  const ink = photo ? "#FFFFFF" : field.ink;
  // Pulled down, it grows to fill the gap.
  const grows = useAnimatedStyle(
    () => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / shape.height }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }),
    [shape.height]
  );
  // The dark the name is read on starts over it, as on a place's photo.
  const shade = useMemo(() => {
    const over = shape.words / shape.height;
    const end = light ? `rgba(${dark}, 0.94)` : look.colors.background;
    return {
      colors: [`rgba(${dark}, 0.5)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.42)`, `rgba(${dark}, 0.78)`, end] as const,
      stops: [0, 0.24, between(0.28, over - 0.2, 0.5), between(0.4, over, 0.66), between(0.56, over + 0.18, 0.86), 1] as const,
    };
  }, [shape.words, shape.height, light, dark, look]);
  // An iPhone sets lines this close to each other higher than the room it gives them, and Android cuts what sticks out.
  const room = fitted ? Math.round(fitted.size * 0.16) : 0;
  const shadow: TextStyle | null = photo ? SHADOW : null;

  return (
    <View style={{ width, height: shape.height, backgroundColor: photo ? (light ? `rgb(${dark})` : look.colors.background) : field.to }}>
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: shape.height, overflow: "hidden" }, grows]}>
        {photo ? (
          <>
            <LinearGradient colors={DUSK[look.id]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={180} accessibilityLabel="Your photo" />
            <LinearGradient pointerEvents="none" colors={shade.colors} locations={shade.stops} style={StyleSheet.absoluteFill} />
          </>
        ) : (
          <>
            <LinearGradient colors={[field.from, field.mid, field.to]} locations={[0, 0.55, 1]} start={{ x: 0.42, y: 0 }} end={{ x: 0.58, y: 1 }} style={StyleSheet.absoluteFill} />
            {name ? <Initial ch={ch} height={shape.height} width={width} look={look} /> : null}
          </>
        )}
      </Animated.View>

      {name && fitted ? (
        <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, top: shape.words, bottom: FOOT }}>
          <RNText
            accessibilityRole="header"
            accessibilityLabel={name}
            allowFontScaling={false}
            suppressHighlighting
            onPress={onName}
            style={[
              { fontFamily: look.display["800"], fontSize: fitted.size, lineHeight: lineOf(fitted.size), letterSpacing: -fitted.size * TIGHT, color: ink, paddingVertical: room, marginVertical: -room, marginRight: -8 },
              shadow,
            ]}
          >
            {fitted.text}
          </RNText>
          <RNText numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={1.15} style={[{ marginTop: UNDER_NAME, height: LINE, fontFamily: "Figtree_600SemiBold", fontSize: 15, lineHeight: LINE, color: ink, opacity: 0.9 }, shadow]}>
            {line}
          </RNText>
          <View style={{ marginTop: OVER_PILLS, flexDirection: "row", alignItems: "center", gap: 8 }}>
            {main ? (
              <MainButton action={{ key: "main", ...main }} fill={field.button} ink={field.onButton} />
            ) : (
              pills.map((p, i) =>
                // The first is there from the start. The counts come in when they have been read.
                i ? (
                  <Rise key={p.key} distance={0}>
                    <PillButton pill={p} photo={Boolean(photo)} look={look} />
                  </Rise>
                ) : (
                  <PillButton key={p.key} pill={p} photo={Boolean(photo)} look={look} />
                )
              )
            )}
          </View>
        </View>
      ) : null}

      {/* The cloth's own edge, where the gold ends. */}
      {photo ? null : (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: look.band ? 4 : 0, backgroundColor: KENTE.black }}>
          <KenteBand thin />
        </View>
      )}
    </View>
  );
});

/** Back, on the field until the name has gone up, and then in a slim header with the name in it. */
export function ProfileBar({ past, shape, top, y, ink, photo, title, ch }: { past: boolean; shape: MeShape; top: number; y: SharedValue<number>; ink: string; photo: string | null; title: string; /** Null where nobody is signed in. */ ch: string | null }) {
  const look = useLook();
  const c = look.colors;
  const at = barAt(shape, top);
  const over = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [at - 28, at - 8], [1, 0], Extrapolation.CLAMP) }), [at]);
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [at - 28, at], [0, 1], Extrapolation.CLAMP) }), [at]);
  const back: Icon = { name: "chevron.left", label: router.canGoBack() ? "Back" : "Home", onPress: closeOrHome };
  let face: ReactNode = null;
  if (photo) face = <Image source={{ uri: photo }} style={{ width: 30, height: 30, borderRadius: 15, marginRight: 10, backgroundColor: c.skeleton }} contentFit="cover" />;
  else if (ch)
    face = (
      <View style={{ width: 30, height: 30, borderRadius: 15, marginRight: 10, backgroundColor: FIELD[look.id].from, alignItems: "center", justifyContent: "center" }}>
        <RNText allowFontScaling={false} style={{ fontFamily: look.display["800"], fontSize: 15, color: FIELD[look.id].ink }}>
          {ch}
        </RNText>
      </View>
    );
  return (
    <>
      <Animated.View
        pointerEvents={past ? "none" : "box-none"}
        accessibilityElementsHidden={past}
        importantForAccessibility={past ? "no-hide-descendants" : "auto"}
        style={[{ position: "absolute", zIndex: 3, left: 0, top: 0, paddingTop: top - 3, paddingLeft: 6 }, over]}
      >
        <IconButton icon={back} color={ink} shadow={photo ? { shadowColor: "#000000", shadowOpacity: 0.55, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : undefined} />
      </Animated.View>
      <Animated.View
        pointerEvents={past ? "auto" : "none"}
        accessibilityElementsHidden={!past}
        importantForAccessibility={past ? "auto" : "no-hide-descendants"}
        style={[{ position: "absolute", zIndex: 3, left: 0, right: 0, top: 0, paddingTop: top, height: top + BAR, backgroundColor: c.background, flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: EDGE }, bar]}
      >
        <IconButton icon={back} color={c.text} />
        {face}
        <Body size={17} weight="700" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </Body>
      </Animated.View>
    </>
  );
}
