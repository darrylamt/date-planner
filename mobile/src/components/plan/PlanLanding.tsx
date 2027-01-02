import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";

/*
 * From the loading screen straight to the plan (owner, 2 Jan 2027, who wanted
 * no summary between them). Places have been going by from right to left, and
 * the plan comes in the same way, as the last of them: the whole of it, on its
 * first stop.
 *
 * Timers and not the ends of animations decide each step, and the plan is put
 * where it belongs whether or not anything moved, so nobody is left looking at
 * the loading screen or at nothing.
 */

/** The least that the finished road is seen for. */
const SEEN = 480;
/** The longest the first stop's photo is waited for. */
const AT_LATEST = 1500;
const MOVE = 560;

type Stage = "building" | "waiting" | "moving" | "here";

export function PlanLanding({
  building,
  loader,
  children,
}: {
  building: boolean;
  loader: ReactNode;
  /** The plan, told whether it is still covered, and asked to say when its first stop can be seen. Not asked for until there is one. */
  children: (covered: boolean, onSeen: () => void) => ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [stage, setStage] = useState<Stage>(building ? "building" : "here");
  const [seen, setSeen] = useState(false);
  const since = useRef(0);
  const x = useSharedValue(building ? 0 : 1);

  // Worked out as it is drawn and not after, so the plan is never on the screen for a moment before it should be.
  const now: Stage = building ? "building" : stage === "building" ? "waiting" : stage;
  useEffect(() => {
    if (building) {
      x.value = 0;
      setSeen(false);
      setStage("building");
    } else {
      since.current = Date.now();
      setStage((was) => (was === "building" ? "waiting" : was));
    }
  }, [building, x]);

  useEffect(() => {
    if (stage !== "waiting") return;
    const t = setTimeout(() => setStage("moving"), Math.max(0, (seen ? SEEN : AT_LATEST) - (Date.now() - since.current)));
    return () => clearTimeout(t);
  }, [stage, seen]);
  useEffect(() => {
    if (stage === "moving") {
      x.value = withTiming(1, { duration: MOVE, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const t = setTimeout(() => setStage("here"), MOVE + 60);
      return () => clearTimeout(t);
    }
    if (stage === "here") x.value = 1;
  }, [stage, x]);

  const comes = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - x.value) * width }] }), [width]);
  const goes = useAnimatedStyle(() => ({ transform: [{ translateX: -x.value * width }] }), [width]);
  const onSeen = useCallback(() => setSeen(true), []);
  const here = now === "here";

  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      {building ? null : (
        <Animated.View accessibilityElementsHidden={!here} importantForAccessibility={here ? "auto" : "no-hide-descendants"} style={[{ flex: 1 }, comes]}>
          {children(!here, onSeen)}
        </Animated.View>
      )}
      {here ? null : <Animated.View style={[StyleSheet.absoluteFill, goes]}>{loader}</Animated.View>}
    </View>
  );
}
