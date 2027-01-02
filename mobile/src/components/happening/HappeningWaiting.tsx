import { View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../look";
import { PressScale } from "../motion";
import { Bone, Skeleton } from "../Skeleton";
import { EDGE, lineOf } from "../venue/VenueTop";
import { WithBack } from "../venue/VenueWaiting";
import { footHigh } from "./HappeningFoot";
import { filmFrom, filmTop } from "./HappeningTop";
import { useLook } from "../../lib/appearance";

/*
 * An event's page, an activity's or a film's, with nothing on it yet, or for
 * good. None of them has a header of its own (_layout.tsx), so each of these
 * has a way back.
 */

/** Most films' names take two lines. */
const FILM_NAME = 2 * lineOf(50);

/** In the shape of what is coming: the picture with its words at the foot of it, and the two buttons. */
export function HappeningComing({ film = false }: { film?: boolean }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const foot = footHigh(insets.bottom);
  const { poster, tall } = filmTop(height, insets.top, foot, FILM_NAME);
  return (
    <WithBack>
      <Skeleton style={{ flex: 1 }}>
        {film ? (
          <>
            <View style={{ height: tall, backgroundColor: look.colors.backgroundElement, paddingTop: filmFrom(insets.top), paddingHorizontal: EDGE }}>
              <Bone w={Math.round(poster * 0.6)} h={poster} r={20} />
              <Bone w="74%" h={36} r={11} style={{ marginTop: 23 }} />
              <Bone w="52%" h={36} r={11} style={{ marginTop: 13 }} />
            </View>
            <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: EDGE, paddingTop: 18 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Bone key={i} w={56} h={74} r={18} />
              ))}
            </View>
          </>
        ) : (
          <View style={{ height: height - foot - 62, backgroundColor: look.colors.backgroundElement, justifyContent: "flex-end", paddingHorizontal: EDGE, paddingBottom: 20 }}>
            <Bone w={190} h={26} r={9} />
            <Bone w={160} h={14} style={{ marginTop: 14 }} />
            <Bone w="82%" h={46} r={12} style={{ marginTop: 14 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
              <Bone w={92} h={18} />
              <Bone w={132} h={40} r={20} />
            </View>
          </View>
        )}
        <View style={{ position: "absolute", left: 16, right: 16, bottom: foot - 64, flexDirection: "row", gap: 10 }}>
          <Bone h={54} r={27} style={{ flex: 1.3 }} />
          <Bone h={54} r={27} style={{ flex: 1 }} />
        </View>
      </Skeleton>
    </WithBack>
  );
}

/** It is over, or could not be read, which are different things to be told. */
export function HappeningMissing({ title, sub, action }: { title: string; sub: string; action: { label: string; onPress: () => void } }) {
  const look = useLook();
  return (
    <WithBack>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 36, gap: 10 }}>
        <Body size={19} weight="700" center>
          {title}
        </Body>
        <Body size={15} tone="secondary" center style={{ lineHeight: 21 }}>
          {sub}
        </Body>
        <PressScale to={0.96} accessibilityRole="button" onPress={action.onPress} style={{ height: 50, borderRadius: 25, paddingHorizontal: 26, marginTop: 12, alignItems: "center", justifyContent: "center", backgroundColor: look.primary }}>
          <Body size={16} weight="700" color={look.onPrimary}>
            {action.label}
          </Body>
        </PressScale>
      </View>
    </WithBack>
  );
}

/** What could not be read, with another go at it. */
export const DidNotLoad = ({ onRetry }: { onRetry: () => void }) => <HappeningMissing title="This page didn't load" sub="Check your connection and try again." action={{ label: "Try again", onPress: onRetry }} />;
