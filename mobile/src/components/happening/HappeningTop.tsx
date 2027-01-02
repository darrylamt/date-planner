import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text as RNText, View, type StyleProp, type TextStyle } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Poster } from "../Poster";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { BAR } from "../venue/VenueBar";
import { DARK, DUSK, EDGE, FIELD, FieldWords, SHADOW, lineOf } from "../venue/VenueTop";
import { fetchPhotoCredit } from "../../lib/data";
import type { Starrable } from "../../lib/eventStars";
import { useFullPicture } from "../../lib/fullPicture";
import type { Look, LookId } from "../../lib/looks";
import { TIGHT, type Fitted } from "../../lib/nameFit";
import { keepShape, shapeSeen } from "../../lib/pictureShape";
import { remindersFor } from "../../lib/starTimes";
import { STRIP } from "./DayStrip";

/*
 * The top of an event's page, an activity's and a film's (owner, 2 Jan 2027),
 * in the manner of a place's page and a plan's stops: its picture is the page,
 * with when, where and what it costs written at the foot of it.
 *
 * A poster is shown whole, on the look's own colour, because its date, its
 * line-up and its price are printed to the edges. A photo fills the screen.
 * With neither, its own words are written large on the colour.
 */

/* What is under the picture, from the bottom up. Everything but the name has a height of its own, so where the name begins is known before anything is drawn. */
const FOOT = 20;
const ROW = 40;
const OVER_ROW = 12;
const OVER_NAME = 5;
const WHERE = 22;
const OVER_WHERE = 9;
const WHEN = 32;

export interface HappeningShape {
  /** How tall the whole of it is. */
  tall: number;
  /** From the top down to the first word. */
  words: number;
  /** The foot of the name. */
  name: number;
}

export function happeningShape(fitted: Fitted, tall: number, has: { when: boolean; where: boolean; row: boolean }): HappeningShape {
  const name = tall - FOOT - (has.row ? ROW + OVER_ROW : 0);
  const over = (has.where ? OVER_NAME + WHERE : 0) + (has.when ? (has.where ? OVER_WHERE : OVER_NAME) + WHEN : 0);
  return { tall, words: name - fitted.lines * lineOf(fitted.size) - over, name };
}

/** Where a film's poster starts, and what is between it, its name and the foot. */
export const filmFrom = (top: number) => top + BAR + 6;
/** Its days, the cinema's name and a row of its times, with what is between them. */
const UNDER_FILM = 18 + STRIP + 18 + 30 + 46 + 14;
/** How tall the whole of a film's is: its poster has what those leave it on the screen, within reason. `name` is how tall its name is. */
export function filmTop(height: number, top: number, foot: number, name: number): { poster: number; tall: number } {
  const others = filmFrom(top) + 16 + name + FOOT;
  const poster = Math.round(Math.max(230, Math.min(330, height - foot - UNDER_FILM - others)));
  return { poster, tall: others + poster };
}

export type Picture = { as: "poster" | "photo"; url: string; /** It is the place's own photo, which may have to be credited. */ venue?: string | null } | { as: "none"; words: string[] };

export const HappeningTop = memo(function HappeningTop({
  look,
  top,
  width,
  shape,
  title,
  fitted,
  when,
  where,
  picture,
  beside,
  row,
  y,
  onPicture,
}: {
  look: Look;
  /** Where the phone's own clock ends. */
  top: number;
  width: number;
  shape: HappeningShape;
  /** In full, as it is said aloud. */
  title: string;
  fitted: Fitted;
  /** "Tonight, 8 pm". A film has its times under it instead. */
  when: string | null;
  /** "Beer Garden, Osu". */
  where: string | null;
  picture: Picture;
  /** To the right of a film's poster, which is narrow. */
  beside?: ReactNode;
  /** Under the name: what it costs, and the star. */
  row?: ReactNode;
  y: SharedValue<number>;
  onPicture: () => void;
}) {
  const photo = picture.as === "photo";
  const { tall } = shape;
  const ink = photo ? "#FFFFFF" : FIELD[look.id].ink;
  const shadow = photo ? SHADOW : null;
  const says = (size: number, line: number, more?: TextStyle): StyleProp<TextStyle> => [{ fontFamily: "Figtree_600SemiBold", fontSize: size, lineHeight: line, color: ink }, shadow, more];
  // An iPhone sets lines this close to each other higher than the room it gives them, and Android cuts what sticks out.
  const room = Math.round(fitted.size * 0.16);
  const from = filmFrom(top);

  return (
    <View style={{ width, height: tall, backgroundColor: photo ? (look.id === "daylight" ? `rgb(${DARK[look.id]})` : look.colors.background) : FIELD[look.id].to }}>
      <Backdrop look={look} y={y} tall={tall}>
        {photo ? <Photo url={picture.url} venue={picture.venue ?? null} title={title} look={look} width={width} tall={tall} words={shape.words} top={top} onPress={onPicture} /> : <Field look={look} />}
      </Backdrop>
      {picture.as === "none" ? <FieldWords words={picture.words} shape={{ height: shape.words, words: tall }} top={top} look={look} whole /> : null}
      {picture.as === "poster" ? <PosterRoom url={picture.url} title={title} look={look} width={width} from={from} to={shape.words - 16} beside={beside} onPress={onPicture} /> : null}

      <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, top: shape.words }}>
        <View pointerEvents="none">
          {when ? (
            <RNText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1} style={[{ fontFamily: look.display["700"], fontSize: 27, lineHeight: WHEN, letterSpacing: -0.8, color: ink, marginBottom: where ? OVER_WHERE : OVER_NAME }, shadow]}>
              {when}
            </RNText>
          ) : null}
          {where ? (
            <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={says(16, WHERE, { marginBottom: OVER_NAME })}>
              {where}
            </RNText>
          ) : null}
          <RNText
            accessibilityRole="header"
            accessibilityLabel={title}
            allowFontScaling={false}
            style={[
              { fontFamily: look.display["800"], fontSize: fitted.size, lineHeight: lineOf(fitted.size), letterSpacing: -fitted.size * TIGHT, color: ink, paddingVertical: room, marginVertical: -room, marginRight: -8 },
              shadow,
            ]}
          >
            {fitted.text}
          </RNText>
        </View>
        {row ? <View style={{ height: ROW, marginTop: OVER_ROW, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>{row}</View> : null}
      </View>
    </View>
  );
});

/** Pulled down, it grows to fill the gap. */
function Backdrop({ look, y, tall, children }: { look: Look; y: SharedValue<number>; tall: number; children: ReactNode }) {
  const grows = useAnimatedStyle(() => (y.value < 0 ? { transform: [{ translateY: y.value / 2 }, { scale: 1 - y.value / tall }] } : { transform: [{ translateY: 0 }, { scale: 1 }] }), [tall]);
  return <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: tall, backgroundColor: look.colors.background }, grows]}>{children}</Animated.View>;
}

function Field({ look }: { look: Look }) {
  const field = FIELD[look.id];
  return look.id === "night" ? (
    <LinearGradient colors={[field.from, field.mid, field.to, look.colors.background]} locations={[0, 0.52, 0.82, 1]} start={{ x: 0.42, y: 0 }} end={{ x: 0.58, y: 1 }} style={StyleSheet.absoluteFill} />
  ) : (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: field.from }]} />
  );
}

const between = (least: number, n: number, most: number) => Math.max(least, Math.min(most, n));
/** Whose photo each place's is, when its licence asks for their name on it (0105). */
const credits = new Map<string, string | null>();

function Photo({ url, venue, title, look, width, tall, words, top, onPress }: { url: string; venue: string | null; title: string; look: Look; width: number; tall: number; words: number; top: number; onPress: () => void }) {
  const { uri, failed } = useFullPicture(url, true);
  const [credit, setCredit] = useState<string | null>(venue ? (credits.get(venue) ?? null) : null);
  useEffect(() => {
    if (!venue || credits.has(venue)) return;
    let on = true;
    void fetchPhotoCredit(venue).then((said) => {
      credits.set(venue, said);
      if (on) setCredit(said);
    });
    return () => {
      on = false;
    };
  }, [venue]);

  // The dark the words are read on starts over them, however many lines the name takes.
  const dark = DARK[look.id];
  const light = look.id === "daylight";
  const shade = useMemo(() => {
    const over = words / tall;
    return {
      colors: [`rgba(${dark}, 0.56)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.5)`, `rgba(${dark}, 0.82)`, light ? `rgb(${dark})` : look.colors.background] as const,
      stops: [0, 0.22, between(0.26, over - 0.24, 0.54), between(0.4, over - 0.01, 0.72), between(0.58, over + 0.14, 0.9), 1] as const,
    };
  }, [words, tall, dark, light, look]);

  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${title}, photo. Opens it full screen.`} onPress={onPress} style={{ width, height: tall, overflow: "hidden" }}>
        <LinearGradient colors={DUSK[look.id]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: "50%", top: "34%" }} transition={180} recyclingKey={url} onError={failed} /> : null}
      </Pressable>
      <LinearGradient pointerEvents="none" colors={shade.colors} locations={shade.stops} style={StyleSheet.absoluteFill} />
      {credit ? (
        <RNText pointerEvents="none" numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ position: "absolute", left: EDGE, right: 110, top: top + BAR + 2, fontFamily: "Figtree_500Medium", fontSize: 10, lineHeight: 13, color: "rgba(255, 255, 255, 0.86)", textShadowColor: "rgba(0, 0, 0, 0.6)", textShadowRadius: 3 }}>
          {credit}
        </RNText>
      ) : null}
    </>
  );
}

/** What a film's poster is, before it has come: all nine on at the start of 2027 were. */
const FILM = 0.585;

function PosterRoom({ url, title, look, width, from, to, beside, onPress }: { url: string; title: string; look: Look; width: number; from: number; to: number; beside?: ReactNode; onPress: () => void }) {
  const { uri, failed } = useFullPicture(url, true, 1080);
  const high = Math.max(90, to - from);
  const [shape, setShape] = useState<number | null>(() => shapeSeen(url) ?? (beside ? FILM : null));
  const [came, setCame] = useState(false);
  const [gone, setGone] = useState(false);
  const field = FIELD[look.id];
  /** In the shape of it until it comes, and for good when it never does. */
  const poster = (wide: number) => {
    const across = shape ? Math.round(Math.min(wide, high * shape)) : 0;
    return (
      <>
        {shape && !came ? (
          <View style={{ width: across, height: Math.round(across / shape), borderRadius: 18, backgroundColor: field.round, alignItems: "center", justifyContent: "center" }}>{gone ? <Symbol name={beside ? "film" : "ticket"} size={40} color={field.ink} /> : null}</View>
        ) : null}
        {uri && !gone ? (
          <Poster
            key={uri}
            uri={uri}
            title={title}
            wide={wide}
            high={high}
            onFailed={() => (uri === url ? setGone(true) : failed())}
            onShape={(s) => {
              keepShape(url, s);
              setShape(s);
              setCame(true);
            }}
            onPress={onPress}
          />
        ) : null}
      </>
    );
  };
  if (!beside) {
    return (
      <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, top: from, height: high, alignItems: "center", justifyContent: "center" }}>
        {poster(width - EDGE * 2)}
      </View>
    );
  }
  // Room is kept for it, so that what is beside it does not move when it comes.
  const wide = Math.min(Math.round((width - EDGE * 2) * 0.56), Math.round(high * (shape ?? FILM)));
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: EDGE, right: EDGE, top: from, height: high, flexDirection: "row", alignItems: "flex-end", gap: 18 }}>
      <View style={{ width: wide, height: high, justifyContent: "flex-end" }}>{poster(wide)}</View>
      <View style={{ flex: 1 }}>{beside}</View>
    </View>
  );
}

/* ── the star, as a button that says what it is for ───────────────────── */

/** "Remind me" only where a reminder will come. What starts within the hour can still be starred. */
export function RemindButton({ what, on, look, photo, tight = false, onPress }: { what: Starrable; on: boolean; look: Look; /** It is on a photo, and not on a colour. */ photo: boolean; /** Beside a film's poster on a small phone. */ tight?: boolean; onPress: () => void }) {
  const field = FIELD[look.id];
  const { date, time } = what;
  const comes = useMemo(() => {
    const will = remindersFor({ date, time }, Date.now());
    return will.eve || will.day;
  }, [date, time]);
  const fill = on ? (photo ? "#FFFFFF" : field.button) : photo ? "rgba(255, 255, 255, 0.17)" : field.round;
  const ink = on ? (photo ? "#0B0B0F" : field.onButton) : photo ? "#FFFFFF" : field.ink;
  return (
    <PressScale
      to={0.95}
      accessibilityRole="switch"
      accessibilityLabel={comes ? "Star it and be reminded" : "Star it"}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={{ height: ROW, borderRadius: ROW / 2, paddingLeft: tight ? 11 : 13, paddingRight: tight ? 12 : 16, flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: tight ? 5 : 7, backgroundColor: fill, borderWidth: photo && !on ? StyleSheet.hairlineWidth * 2 : 0, borderColor: "rgba(255, 255, 255, 0.26)" }}
    >
      <Symbol name={on ? "star.fill" : "star"} size={16} weight="semibold" color={ink} />
      <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Figtree_700Bold", fontSize: tight ? 14 : 15, color: ink }}>
        {on ? "Starred" : comes ? "Remind me" : "Star it"}
      </RNText>
    </PressScale>
  );
}

/** Where the header's ground comes in: as the first of the words reaches it. */
export const happeningBar = (shape: HappeningShape, top: number) => Math.max(1, shape.words - top - BAR - 2);

/** What is written on the picture, or on the colour round it: for the icons and the phone's own clock. */
export const happeningInk = (look: LookId, picture: Picture["as"]) => (picture === "photo" ? "#FFFFFF" : FIELD[look].ink);
