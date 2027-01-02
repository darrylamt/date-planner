import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text as RNText, View, useWindowDimensions, type StyleProp, type TextStyle } from "react-native";
import Animated, { Easing, Extrapolation, ReduceMotion, cancelAnimation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../look";
import { Poster } from "../Poster";
import { Roller, Turning } from "../redesign/Building";
import { forParty } from "../redesign/Questions";
import { stopColours } from "../redesign/stopColours";
import { Symbol } from "../Symbol";
import { BAR } from "../venue/VenueBar";
import { BUTTON, DARK, DUSK, EDGE, FIELD, SHADOW, lineOf } from "../venue/VenueTop";
import { PlanRoad, ROAD, type RoadStop } from "./PlanRoad";
import { useLook } from "../../lib/appearance";
import { addMins12, longDate, time12 } from "../../lib/format";
import type { Look } from "../../lib/looks";
import { TIGHT, fitName } from "../../lib/nameFit";
import { smallPicture } from "../../lib/smallPicture";
import { clockSays } from "../../lib/stopFacts";
import { dealt, faintWords, fetchTries, rolesFor, type FilmPick, type Tried, type Tries } from "../../lib/tries";
import type { PlanInputs } from "../../lib/types";
import { USUAL_SECS, headingFor, stepsSaid, whereSaid, type BuildStep } from "../../lib/whileBuilding";

/*
 * A plan being built (owner, 2 Jan 2027, who asked for another loading screen,
 * and for the full plan to open straight after it). It is the plan's own page
 * with places going by on it: real ones from where they asked for, tried for
 * each stop in turn and swiped past, as the plan is once it is here. Under
 * them is the plan's road, with its car on the way from when they start to
 * when they finish, and where the button will be, what is being done. The
 * plan comes in as the last of the pages (PlanLanding.tsx).
 *
 * None of it rests under Reduce Motion: like the phone's own spinner, moving
 * is how it says that something is happening (3 Nov 2026).
 */

const NEVER = ReduceMotion.Never;
/** How long the first page stays, and each place after it, with the time it takes to come. */
const COVER = 1900;
const STAY = 2300;
const SLIDE = 640;
/** How long past that the next one's photo is waited for. After it, its name goes by without one. */
const PATIENCE = 2400;
/** How far a photo lags behind its page as it goes by, as on the plan. */
const DRIFT = 68;

const FOOT = 24;
const OVER_NAME = 5;
const WHERE = 22;
const OVER_WHERE = 9;
const SAYS = 32;

/** The first page, which is there before anything has been read. */
const OPENING = "opening";

export function PlanBuilding({
  inputs,
  film,
  done,
}: {
  inputs: PlanInputs;
  /** The film they are planning round, if they are. */
  film: FilmPick | null;
  /** The plan is here: the car goes the rest of the way. */
  done: boolean;
}) {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // As on the plan itself (ItineraryView), so nothing moves when one becomes the other.
  const clear = Math.max(insets.bottom + 5, 16);
  const [tall, setTall] = useState(() => height - ROAD - 9 - BUTTON - clear);

  /* ── what goes by ── */
  const [tries, setTries] = useState<Tries | null>(null);
  useEffect(() => {
    let on = true;
    const give = (t: Tries) => {
      if (!on) return;
      on = false;
      clearTimeout(late);
      setTries(t);
    };
    // On a slow line it goes on without real places rather than standing still.
    const late = setTimeout(() => give({ places: [], total: null, picked: null }), 4000);
    void fetchTries(inputs, film).then(give);
    return () => {
      on = false;
      clearTimeout(late);
    };
    // The answers do not change while a plan is built from them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const where = whereSaid(inputs).short;
  const heading = headingFor(inputs);
  const opening = useMemo<Tried>(
    () => ({ id: OPENING, n: 0, says: longDate(inputs.date).replace(/^(\w{3})\w*,?/, "$1"), name: heading, where: `${where}, ${forParty(inputs.partySize)}`, picture: null, poster: false, credit: null }),
    [heading, inputs.date, inputs.partySize, where]
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deck = useMemo(() => (tries ? dealt(inputs, tries, where) : null), [tries]);
  const [first] = useState(() => faintWords(inputs, null));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const faint = useMemo(() => faintWords(inputs, tries), [tries]);
  const pageAt = (k: number): Tried | null => (k === 0 ? opening : deck?.length ? deck[(k - 1) % deck.length] : null);

  const at = useSharedValue(0);
  const [i, setI] = useState(0);
  // Whether the next one can be shown: with its photo, or "plain", without one.
  const [ready, setReady] = useState<Record<number, "ok" | "plain">>({});
  const since = useRef(Date.now());
  const onReady = useCallback((k: number, how: "ok" | "plain") => setReady((was) => (was[k] ? was : { ...was, [k]: how })), []);
  // One place, and nothing after it, is stayed on.
  const more = Boolean(deck && (deck.length > 1 || (deck.length === 1 && i === 0)));
  const next = ready[i + 1];
  useEffect(() => {
    if (done || !more) return;
    const wait = Math.max(0, (i === 0 ? COVER : STAY) + (next ? 0 : PATIENCE) - (Date.now() - since.current));
    const t = setTimeout(() => {
      onReady(i + 1, "plain");
      since.current = Date.now();
      setI(i + 1);
    }, wait);
    return () => clearTimeout(t);
  }, [i, next, more, done, onReady]);
  useEffect(() => {
    if (i) at.value = withTiming(i, { duration: SLIDE, easing: Easing.inOut(Easing.cubic), reduceMotion: NEVER });
  }, [i, at]);

  // Which one the words over the top are on: the one coming in, once it is under them.
  const [under, setUnder] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setUnder(i), i ? SLIDE / 2 : 0);
    return () => clearTimeout(t);
  }, [i]);
  const ink = inkOf(look, pageAt(under), under, ready[under] === "plain");
  const title = useAnimatedStyle(() => ({ opacity: interpolate(at.value, [0.45, 1], [0, 1], Extrapolation.CLAMP) }));

  /* ── how far along ── */
  const stops = Math.max(1, rolesFor(inputs).length);
  const road = useMemo<RoadStop[]>(() => {
    const short = (t: string) => clockSays(t).replace(":00", "");
    const stop = (label: string): RoadStop => ({ label, aloud: label });
    return [stop(short(time12(inputs.startTime))), ...Array.from({ length: stops - 1 }, () => stop("")), stop(short(addMins12(inputs.startTime, inputs.hours * 60)))];
  }, [inputs.startTime, inputs.hours, stops]);
  const secs = useSharedValue(0);
  const end = useSharedValue(0);
  useEffect(() => {
    secs.value = withTiming(150, { duration: 150_000, easing: Easing.linear, reduceMotion: NEVER });
    return () => cancelAnimation(secs);
  }, [secs]);
  useEffect(() => {
    if (done) end.value = withTiming(1, { duration: 420, easing: Easing.inOut(Easing.cubic), reduceMotion: NEVER });
  }, [done, end]);
  // An estimate from how long plans take. It slows as it goes, and is not there until the plan is.
  const along = useDerivedValue(() => {
    const p = 0.93 * (1 - Math.exp((-1.5 * secs.value) / USUAL_SECS));
    return (p + (1 - p) * end.value) * stops;
  }, [stops]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <StatusBar style={lightInk(ink) ? "light" : "dark"} animated />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flex: 1, overflow: "hidden" }}
        onLayout={(e) => {
          const now = Math.round(e.nativeEvent.layout.height);
          if (Math.abs(now - tall) > 1) setTall(now);
        }}
      >
        {[i - 1, i, i + 1, i + 2].map((k) => {
          const page = k < 0 ? null : pageAt(k);
          // With one place there is no going round to it again.
          if (!page || (k > 1 && !more)) return null;
          return (
            <TriedPage
              key={k}
              page={page}
              k={k}
              look={look}
              width={width}
              tall={tall}
              top={insets.top}
              at={at}
              on={k <= i}
              plain={ready[k] === "plain"}
              words={k ? faint : first}
              onReady={onReady}
            />
          );
        })}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: EDGE, right: EDGE, top: insets.top, height: BAR, justifyContent: "center" }, title]}>
          <Body size={16} weight="700" color={ink} center numberOfLines={1} style={ink === "#FFFFFF" ? SHADOW : undefined}>
            {heading}
          </Body>
        </Animated.View>
      </View>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <PlanRoad stops={road} at={along} here={-1} onGo={nowhere} />
      </View>
      <View style={{ paddingTop: 9, paddingHorizontal: EDGE, paddingBottom: clear, backgroundColor: c.background }}>
        <Doing steps={stepsSaid(inputs, tries?.total ?? null, Math.floor((width - EDGE * 2 - 74) / 8))} done={done} heading={heading} />
      </View>
    </View>
  );
}

const nowhere = () => undefined;
/** Whether something written in this is light, so what is behind it is dark. */
const lightInk = (hex: string) => /^#([c-f][0-9a-f]){3}$/i.test(hex);

/** A page with no photo is one of the look's own colours, a different one each time. The first is the plan's own. */
function toneOf(look: Look, k: number): { bg: string; ink: string } {
  const tone = stopColours(look)[k % 3];
  return k === 0 ? { bg: FIELD[look.id].from, ink: FIELD[look.id].ink } : { bg: tone.bg, ink: tone.fg };
}
const overPhoto = (page: Tried | null, plain: boolean) => Boolean(page?.picture && !page.poster && !plain);
const inkOf = (look: Look, page: Tried | null, k: number, plain: boolean) => (overPhoto(page, plain) ? "#FFFFFF" : toneOf(look, k).ink);

const TriedPage = memo(function TriedPage({
  page,
  k,
  look,
  width,
  tall,
  top,
  at,
  on,
  plain,
  words,
  onReady,
}: {
  page: Tried;
  /** Where it is in the line of them. */
  k: number;
  look: Look;
  width: number;
  tall: number;
  /** Where the phone's own clock ends. */
  top: number;
  at: SharedValue<number>;
  /** It is on the screen, or on its way in. */
  on: boolean;
  /** Without its picture, which was too long coming. */
  plain: boolean;
  words: string[];
  onReady: (k: number, how: "ok" | "plain") => void;
}) {
  const light = look.id === "daylight";
  const photo = overPhoto(page, plain);
  const tone = toneOf(look, k);
  const ink = photo ? "#FFFFFF" : tone.ink;
  const fitted = useMemo(() => fitName(page.name, look.id, width - EDGE * 2, Math.round(Math.min(width * 0.132, tall * 0.078))), [page.name, look.id, width, tall]);
  const from = tall - FOOT - fitted.lines * lineOf(fitted.size) - OVER_NAME - WHERE - OVER_WHERE - SAYS;

  useEffect(() => {
    if (!page.picture) onReady(k, "ok");
  }, [page.picture, k, onReady]);

  const slides = useAnimatedStyle(() => ({ transform: [{ translateX: (k - at.value) * width }] }), [k, width]);
  // It comes slowly nearer for as long as it is looked at.
  const near = useSharedValue(0);
  useEffect(() => {
    if (on && photo) near.value = withTiming(1, { duration: 7000, easing: Easing.out(Easing.quad), reduceMotion: NEVER });
  }, [on, photo, near]);
  const drifts = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(at.value - k, [-1, 1], [-DRIFT, DRIFT], Extrapolation.CLAMP) }, { scale: 1 + near.value * 0.09 }] }), [k]);

  const dark = DARK[look.id];
  const over = from / tall;
  const number = stopColours(look)[(page.n - 1) % 3];
  const badge = !photo ? { bg: tone.ink, fg: tone.bg } : light && number?.bg === look.primary ? { bg: "#FFFFFF", fg: "#0B0B0F" } : number;
  const body = (size: number, lineHeight: number): StyleProp<TextStyle> => [{ fontFamily: "Figtree_600SemiBold", fontSize: size, lineHeight, color: ink }, photo ? SHADOW : null];
  const room = Math.round(fitted.size * 0.16);

  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width, height: tall, overflow: "hidden", backgroundColor: photo ? `rgb(${dark})` : tone.bg }, slides]}>
      {photo ? (
        <>
          <LinearGradient colors={DUSK[look.id]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View style={[{ position: "absolute", left: -DRIFT, top: 0, width: width + DRIFT * 2, height: tall }, drifts]}>
            <Image
              source={{ uri: smallPicture(page.picture!, 1080) }}
              style={{ flex: 1 }}
              contentFit="cover"
              contentPosition={{ left: "50%", top: "30%" }}
              onLoad={() => onReady(k, "ok")}
              onError={() => onReady(k, "plain")}
            />
          </Animated.View>
          <LinearGradient
            colors={[`rgba(${dark}, 0.56)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0)`, `rgba(${dark}, 0.5)`, `rgba(${dark}, 0.84)`, light ? `rgb(${dark})` : look.colors.background]}
            locations={[0, 0.24, Math.min(0.56, over - 0.2), Math.min(0.78, over + 0.02), Math.min(0.92, over + 0.14), 1]}
            style={StyleSheet.absoluteFill}
          />
          {page.credit ? (
            // A licence asks for the photographer's name on the photo (0105).
            <RNText numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ position: "absolute", left: EDGE, right: 110, top: top + BAR + 2, fontFamily: "Figtree_500Medium", fontSize: 10, lineHeight: 13, color: "rgba(255, 255, 255, 0.86)", textShadowColor: "rgba(0, 0, 0, 0.6)", textShadowRadius: 3 }}>
              {page.credit}
            </RNText>
          ) : null}
        </>
      ) : page.poster && page.picture && !plain ? (
        <View style={{ position: "absolute", left: EDGE, right: EDGE, top: top + BAR + 6, height: Math.max(60, from - 18 - top - BAR - 6), alignItems: "center", justifyContent: "center" }}>
          <Poster uri={smallPicture(page.picture, 828)} title={page.name} wide={width - EDGE * 2} high={Math.max(60, from - 18 - top - BAR - 6)} onReady={() => onReady(k, "ok")} onFailed={() => onReady(k, "plain")} />
        </View>
      ) : (
        <>
          {k || look.id !== "night" ? null : <LinearGradient colors={[FIELD.night.from, FIELD.night.mid, FIELD.night.to, look.colors.background]} locations={[0, 0.52, 0.82, 1]} start={{ x: 0.42, y: 0 }} end={{ x: 0.58, y: 1 }} style={StyleSheet.absoluteFill} />}
          <Drifting words={words} ink={tone.ink} look={look} width={width} tall={tall} top={top} under={from} />
        </>
      )}

      <View style={{ position: "absolute", left: EDGE, right: EDGE, top: from }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: SAYS, marginBottom: OVER_WHERE }}>
          {page.n ? (
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: badge.bg, alignItems: "center", justifyContent: "center" }}>
              <RNText allowFontScaling={false} style={{ fontFamily: "Figtree_700Bold", fontSize: 15, color: badge.fg }}>
                {String(page.n)}
              </RNText>
            </View>
          ) : null}
          <RNText allowFontScaling={false} numberOfLines={1} style={[{ fontFamily: look.display["800"], fontSize: page.n ? 23 : 27, lineHeight: SAYS, letterSpacing: -0.8, color: ink, flexShrink: 1 }, photo ? SHADOW : null]}>
            {page.says}
          </RNText>
        </View>
        <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={body(16, WHERE)}>
          {page.where}
        </RNText>
        <RNText
          allowFontScaling={false}
          style={[
            {
              fontFamily: look.display["800"],
              fontSize: fitted.size,
              lineHeight: lineOf(fitted.size),
              letterSpacing: -fitted.size * TIGHT,
              color: ink,
              // An iPhone sets lines this close higher than the room it gives them, and Android cuts what sticks out.
              paddingVertical: room,
              marginTop: OVER_NAME - room,
              marginBottom: -room,
              marginRight: -8,
            },
            photo ? SHADOW : null,
          ]}
        >
          {fitted.text}
        </RNText>
      </View>
    </Animated.View>
  );
});

/* ── the words behind a name with no photo ────────────────────────────── */

const WORD_LINE = 50;
/** How far the lines go, and how long they take over it. */
const WANDER = 230;

/** As on a stop with no photo (FieldWords), but on the move: a line to the left, and the next to the right. */
function Drifting({ words, ink, look, width, tall, top, under }: { words: string[]; ink: string; look: Look; width: number; tall: number; top: number; /** They end here: under it is the name. */ under: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 15_000, easing: Easing.inOut(Easing.sin), reduceMotion: NEVER }), -1, true, undefined, NEVER);
    return () => cancelAnimation(v);
  }, [v]);
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -v.value * WANDER }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: (v.value - 1) * WANDER }] }));
  const from = top + 49;
  const lines = Math.max(0, Math.floor((Math.min(tall, under) + 6 - from) / WORD_LINE));
  const line = (n: number) => {
    const start = (n * 3) % words.length;
    return [...words.slice(start), ...words, ...words].slice(0, 7).join("  ·  ");
  };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {[left, right].map((moves, side) => (
        <Animated.View key={side} style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: width + WANDER + 190 }, moves]}>
          {Array.from({ length: lines }, (_, n) =>
            n % 2 === side ? (
              <RNText
                key={n}
                numberOfLines={1}
                ellipsizeMode="clip"
                allowFontScaling={false}
                style={{
                  position: "absolute",
                  top: from + n * WORD_LINE,
                  left: -10 - ((n * 97) % 150),
                  width: width + WANDER + 190,
                  fontFamily: look.display["800"],
                  fontSize: 41,
                  lineHeight: WORD_LINE,
                  letterSpacing: -1.4,
                  color: ink,
                  opacity: n === lines - 1 ? 0.08 : 0.14,
                }}
              >
                {line(n)}
              </RNText>
            ) : null
          )}
        </Animated.View>
      ))}
    </View>
  );
}

/* ── what is being done ───────────────────────────────────────────────── */

/** Where the plan's button will be, and its size: what the planner is doing about now. */
function Doing({ steps, done, heading }: { steps: BuildStep[]; done: boolean; heading: string }) {
  const look = useLook();
  const c = look.colors;
  const [now, setNow] = useState(0);
  const times = steps.map((s) => s.at).join();
  useEffect(() => {
    const waits = times.split(",").map((t, i) => setTimeout(() => setNow((n) => Math.max(n, i)), Number(t) * 1000));
    return () => waits.forEach(clearTimeout);
  }, [times]);
  const say = done ? "Here it is" : steps[Math.min(now, steps.length - 1)].say;
  const words = (s: string) => (
    <Body size={16} weight="600" numberOfLines={1}>
      {s}
    </Body>
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${heading}. ${say}`}
      accessibilityLiveRegion="polite"
      style={{ height: BUTTON, borderRadius: BUTTON / 2, backgroundColor: c.backgroundSelected, flexDirection: "row", alignItems: "center", gap: 13, paddingLeft: 20, paddingRight: 20 }}
    >
      <View style={{ width: 21, height: 21, alignItems: "center", justifyContent: "center" }}>{done ? <Symbol name="checkmark" size={19} weight="bold" color={c.accent} /> : <Turning size={21} />}</View>
      <View style={{ flex: 1 }}>
        <Roller show={say} size={words("Osu")}>
          {words(say)}
        </Roller>
      </View>
    </View>
  );
}
