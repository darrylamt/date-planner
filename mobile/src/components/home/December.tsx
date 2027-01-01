import { useEffect, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useBurst } from "../Burst";
import { GUTTER } from "../../theme";
import { GIFTS, useSeason } from "../../lib/season";
import { useShake } from "../../lib/shake";
import { startNewPlan } from "../../lib/startPlan";
import { ChristmasCard, Snowfall } from "../season/Christmas";

/*
 * What December adds to Home, all in one place so the other eleven months have
 * none of it: neither of these is on the screen outside the season.
 */

/** The gingerbread card, under the photo. */
export function DecemberCard() {
  const { day } = useSeason();
  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>
      <ChristmasCard day={day} onPlan={() => void startNewPlan(undefined, "home_season")} />
    </View>
  );
}

/** Shaking the phone brings a storm for a few seconds, and Christmas Day one burst on the first visit. Over everything, in nobody's way. */
export function DecemberSky({ focused }: { focused: boolean }) {
  const { day } = useSeason();
  const burst = useBurst();
  const { width, height } = useWindowDimensions();
  const [storm, setStorm] = useState(0);
  useShake(
    () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStorm((n) => n + 1);
    },
    focused,
    1.7
  );
  useEffect(() => {
    if (!storm) return;
    const t = setTimeout(() => setStorm(0), 4500);
    return () => clearTimeout(t);
  }, [storm]);
  useEffect(() => {
    if (day !== "christmas") return;
    const key = `duro.season.burst.${new Date().getFullYear()}.${day}`;
    let t: ReturnType<typeof setTimeout> | undefined;
    void AsyncStorage.getItem(key).then((seen) => {
      if (seen) return;
      void AsyncStorage.setItem(key, "1");
      t = setTimeout(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        burst(width / 2, height * 0.4, GIFTS, 24, 28);
      }, 700);
    });
    return () => {
      if (t) clearTimeout(t);
    };
  }, [day, burst, width, height]);
  // The light snow is over every screen (SeasonSnow, root layout); this is on top of it.
  return storm ? <Snowfall key={storm} storm count={56} height={height} /> : null;
}
