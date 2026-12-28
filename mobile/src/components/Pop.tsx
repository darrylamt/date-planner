import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "./Text";
import { Symbol } from "./Symbol";
import { useReducedMotion } from "./motion";
import { Face } from "./groups/Face";
import { HAIRLINE, space } from "../theme";
import { useTheme } from "../lib/useTheme";
import { useLook } from "../lib/appearance";
import { addLayer, lastTouch, noteTouch, type Pop, type PopAction, type Spot } from "../lib/pop";

/** Room kept at the screen's edges, and between a menu and what it sprang from. */
const EDGE = 14;
const GAP = 10;
const MENU = 300;
const LEAVES = 130;

/**
 * The app's popups, drawn (lib/pop.ts says when).
 *
 * One of these lies over the whole app, and one inside every sheet, because
 * the phone puts a sheet above anything React draws under it.
 *
 * They answer straight away: the choice runs on the tap and the popup fades
 * over whatever it did. A question asked by an answer ("Block Kofi?") waits
 * for this one to go and takes its place, so nobody has to time it.
 */
export function PopLayer({ inSheet = false }: { inSheet?: boolean }) {
  const path = usePathname();
  const [pop, setPop] = useState<(Pop & { spot: Spot | null }) | null>(null);
  const open = useRef(false);
  const leaving = useRef(false);
  const next = useRef<Pop | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const size = useRef({ width: 0, height: 0 });

  const put = useCallback(
    (p: Pop) => {
      const spot = inSheet ? null : p.from === "touch" ? lastTouch() : (p.from ?? null);
      // A card covers the foot of the screen, where the keyboard would be over it. A menu stands clear of the keyboard instead.
      if (!spot) Keyboard.dismiss();
      open.current = true;
      setPop({ ...p, spot });
    },
    [inSheet]
  );

  const close = useCallback(() => {
    if (!open.current || leaving.current) return;
    leaving.current = true;
    Animated.timing(v, { toValue: 0, duration: LEAVES, useNativeDriver: false }).start();
    // By the clock, not the animation's word that it finished: a popup that never went would block the app.
    setTimeout(() => {
      leaving.current = false;
      open.current = false;
      const after = next.current;
      next.current = null;
      if (after) put(after);
      else setPop(null);
    }, LEAVES + 10);
  }, [put, v]);

  const shown = useRef<Pop | null>(null);
  shown.current = pop;
  const leave = useCallback(
    (then?: PopAction) => {
      if (!open.current || leaving.current) return;
      const was = shown.current;
      close();
      was?.onClose?.();
      then?.onPress();
    },
    [close]
  );

  // The sign-in screen is a native modal above this layer: whatever is asked there, the phone asks.
  const under = !inSheet && path === "/login";
  useEffect(
    () =>
      addLayer((p) => {
        // A sheet barely taller than a question has no room for one.
        if (under || (inSheet && size.current.height < 320)) return false;
        if (open.current) {
          next.current = p;
          leave();
        } else put(p);
        return true;
      }),
    [under, inSheet, put, leave]
  );

  useLayoutEffect(() => {
    if (!pop) return;
    v.setValue(0);
    if (reduced) Animated.timing(v, { toValue: 1, duration: 120, useNativeDriver: false }).start();
    else Animated.spring(v, { toValue: 1, useNativeDriver: false, speed: 22, bounciness: 6 }).start();
    // Never left invisible because an animation did not run (the sign-in screen once was).
    const safety = setTimeout(() => {
      if (!leaving.current) v.setValue(1);
    }, 700);
    return () => clearTimeout(safety);
  }, [pop, reduced, v]);

  // Going somewhere else takes it with the screen it was about; Android's Back shuts it and nothing more.
  useEffect(() => leave, [path, leave]);
  useEffect(() => {
    if (!pop) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => sub.remove();
  }, [pop, leave]);

  const measure = (e: LayoutChangeEvent) => {
    size.current = e.nativeEvent.layout;
  };
  return (
    <View pointerEvents={pop ? "auto" : "none"} style={StyleSheet.absoluteFill} onLayout={measure}>
      {pop ? <Drawn pop={pop} v={v} still={reduced} inSheet={inSheet} tall={size.current.height} leave={leave} /> : null}
    </View>
  );
}

/** The app under its popups. Notes every touch, for a menu to spring from. */
export function PopRoot({ children }: { children: ReactNode }) {
  const note = (e: GestureResponderEvent) => {
    // The finger that just landed, not one already resting on the screen.
    const t = e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent;
    noteTouch(t.pageX, t.pageY);
  };
  return (
    <View style={{ flex: 1 }} onTouchStart={note}>
      {children}
      <PopLayer />
    </View>
  );
}

function Drawn({ pop, v, still, inSheet, tall, leave }: { pop: Pop & { spot: Spot | null }; v: Animated.Value; still: boolean; inSheet: boolean; tall: number; leave: (a?: PopAction) => void }) {
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  // The layer's own height where it is known: Android's window can leave its bars out, and a menu is placed from the bottom.
  const height = tall || windowHeight;
  const box = useRef<View>(null);
  // Somebody who cannot see the space around a menu needs something to press to shut it.
  const [reader, setReader] = useState(false);
  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void AccessibilityInfo.isScreenReaderEnabled().then(setReader);
    const t = setTimeout(() => {
      if (box.current) AccessibilityInfo.sendAccessibilityEvent?.(box.current as never, "focus");
    }, 150);
    return () => clearTimeout(t);
  }, [pop]);

  const pick = (a: PopAction) => {
    void Haptics.selectionAsync();
    leave(a);
  };

  const { spot, actions } = pop;
  const surface = {
    // Daylight's raised colour is a grey for tiles on white; a popup there is white on the dimmed page.
    backgroundColor: look.scheme === "light" ? c.background : c.backgroundElement,
    borderWidth: look.scheme === "light" ? 0 : 1,
    borderColor: c.border,
    shadowColor: "#000",
    shadowOpacity: look.scheme === "light" ? 0.18 : 0.5,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  };
  const fade = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: "clamp" });
  const scrim = (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: spot ? "rgba(0, 0, 0, 0.28)" : "rgba(0, 0, 0, 0.5)", opacity: fade }]}>
      <Pressable style={{ flex: 1 }} onPress={() => leave()} accessibilityRole="button" accessibilityLabel="Close" />
    </Animated.View>
  );
  const modal = { ref: box, accessible: false, accessibilityViewIsModal: true, onAccessibilityEscape: () => leave() } as const;

  if (spot) {
    const keyboard = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
    const floor = Math.min(height - insets.bottom, keyboard?.screenY ?? height) - EDGE;
    const ceiling = insets.top + EDGE;
    const over = spot.y - GAP - ceiling;
    const beneath = floor - (spot.y + spot.height + GAP);
    // Its name at the top, and its Close where somebody needs one.
    const frame = (pop.who ? 78 : 58) + (reader ? 60 : 0);
    // About what it needs, to choose a side before it is measured.
    const needs = frame + actions.reduce((n, a) => n + (a.sub ? 60 : 52), 0);
    const above = beneath < needs && (over >= needs || over > beneath);
    const w = Math.min(MENU, width - EDGE * 2);
    const middle = spot.x + spot.width / 2;
    const left = Math.max(EDGE, Math.min(width - EDGE - w, middle < width / 2 ? spot.x - 4 : spot.x + spot.width + 4 - w));
    return (
      <>
        {scrim}
        <Animated.View
          {...modal}
          style={[
            surface,
            {
              position: "absolute",
              left,
              width: w,
              ...(above ? { bottom: height - spot.y + GAP } : { top: spot.y + spot.height + GAP }),
              borderRadius: 24,
              padding: 7,
              opacity: fade,
              // Grows out of what was tapped, not out of its own middle.
              transformOrigin: [middle - left, above ? "100%" : 0, 0],
              transform: still ? [] : [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }],
            },
          ]}
        >
          <Head pop={pop} />
          <Choices actions={actions} max={Math.max(140, (above ? over : beneath) - frame)} onPick={pick} />
          {reader ? <Way text="Close" onPress={() => leave()} /> : null}
        </Animated.View>
      </>
    );
  }

  const one = actions.length === 1 ? actions[0] : null;
  return (
    <>
      {scrim}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", alignItems: "center", paddingHorizontal: EDGE - 2, paddingBottom: Math.max(insets.bottom, EDGE) }]}>
        <Animated.View
          {...modal}
          style={[
            surface,
            {
              alignSelf: "center",
              width: "100%",
              maxWidth: 440,
              borderRadius: 32,
              padding: space.xl,
              gap: space.lg,
              opacity: fade,
              transform: still ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
            },
          ]}
        >
          <View style={{ gap: space.sm }}>
            {pop.who ? <Face person={pop.who} size={52} /> : one?.icon ? <Tile a={one} size={52} /> : null}
            <Text variant="title2" accessibilityRole="header" style={{ marginTop: pop.who || one?.icon ? space.xs : 0 }}>
              {pop.title}
            </Text>
            {pop.message ? (
              <Text variant="callout" tone="secondary">
                {pop.message}
              </Text>
            ) : null}
          </View>
          {actions.length > 1 ? (
            <View style={{ marginHorizontal: -space.sm }}>
              <Choices actions={actions} max={Math.round(height * (inSheet ? 0.32 : 0.46))} onPick={pick} />
            </View>
          ) : null}
          <View style={{ gap: space.sm }}>
            {one ? <Way text={one.text} kind={one.destructive ? "danger" : "main"} onPress={() => pick(one)} /> : null}
            <Way text={pop.cancel ?? (actions.length ? "Cancel" : "OK")} kind={actions.length ? "quiet" : "main"} onPress={() => leave()} />
          </View>
        </Animated.View>
      </View>
    </>
  );
}

/** Whose menu it is, or what it is about. */
function Head({ pop }: { pop: Pop }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 9, paddingTop: 8, paddingBottom: pop.who ? 10 : 6 }}>
      {pop.who ? <Face person={pop.who} size={42} /> : null}
      <View style={{ flex: 1 }}>
        <Text variant={pop.who ? "headline" : "footnote"} weight="700" tone={pop.who ? "label" : "secondary"} numberOfLines={2} accessibilityRole="header">
          {pop.title}
        </Text>
        {pop.message ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {pop.message}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The choices, one under the other. What cannot be undone comes last, under a line of its own. */
function Choices({ actions, max, onPick }: { actions: PopAction[]; max: number; onPick: (a: PopAction) => void }) {
  const c = useTheme();
  return (
    <ScrollView style={{ maxHeight: max, flexGrow: 0 }} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={actions.length > 6}>
      {actions.map((a, i) => (
        <View key={`${i}${a.text}`}>
          {a.destructive && i > 0 && !actions[i - 1].destructive ? <View style={{ height: HAIRLINE * 2, backgroundColor: c.border, marginHorizontal: 9, marginVertical: 5 }} /> : null}
          <Pressable
            onPress={() => onPick(a)}
            accessibilityRole="button"
            accessibilityState={a.chosen === undefined ? undefined : { selected: a.chosen }}
            accessibilityLabel={a.sub ? `${a.text}. ${a.sub}` : a.text}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space.md,
              minHeight: a.sub ? 58 : 50,
              paddingHorizontal: 9,
              paddingVertical: 7,
              borderRadius: 17,
              backgroundColor: pressed ? (a.destructive ? c.dangerSoft : c.backgroundSelected) : "transparent",
            })}
          >
            {a.art || a.icon ? <Tile a={a} size={38} /> : null}
            <View style={{ flex: 1 }}>
              <Text variant="callout" weight="600" tone={a.destructive ? "red" : "label"}>
                {a.text}
              </Text>
              {a.sub ? (
                <Text variant="footnote" tone="secondary">
                  {a.sub}
                </Text>
              ) : null}
            </View>
            {a.chosen ? <Symbol name="checkmark" size={16} color={c.accent} weight="bold" /> : null}
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

/** A choice's icon on its soft square, red where it cannot be undone. */
function Tile({ a, size }: { a: PopAction; size: number }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, alignItems: "center", justifyContent: "center", backgroundColor: a.destructive ? c.dangerSoft : c.accentSoft }}>
      {a.art ?? (a.icon ? <Symbol name={a.icon} size={size * 0.46} color={a.destructive ? c.danger : c.accent} weight="semibold" /> : null)}
    </View>
  );
}

/** A card's own button. */
function Way({ text, kind = "quiet", onPress }: { text: string; kind?: "main" | "danger" | "quiet"; onPress: () => void }) {
  const c = useTheme();
  const look = useLook();
  // The dark looks' red is light enough that white on it cannot be read.
  const bg = kind === "main" ? look.primary : kind === "danger" ? c.danger : c.backgroundSelected;
  const fg = kind === "main" ? look.onPrimary : kind === "quiet" ? c.text : look.scheme === "dark" ? c.background : "#FFFFFF";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 26, paddingHorizontal: space.lg, paddingVertical: 12, alignItems: "center", justifyContent: "center", backgroundColor: bg, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <Text variant="body" weight="700" center style={{ color: fg }}>
        {text}
      </Text>
    </Pressable>
  );
}
