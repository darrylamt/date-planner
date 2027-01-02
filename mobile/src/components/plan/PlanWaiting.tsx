import { Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../look";
import { Bone, Skeleton } from "../Skeleton";
import { EDGE } from "../venue/VenueTop";
import { WithBack } from "../venue/VenueWaiting";
import { useLook } from "../../lib/appearance";

/*
 * A plan on its way, or one that cannot be opened. Like a place's page it has
 * no header of its own (_layout.tsx), so each of these has a way back.
 */

/** In the shape of what is coming: a photo with its words at the foot, the road, and the button. */
export function PlanComing() {
  const c = useLook().colors;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const foot = Math.max(insets.bottom + 5, 16);
  return (
    <WithBack>
      <Skeleton style={{ flex: 1 }}>
        <View style={{ height: height - 123 - foot, backgroundColor: c.backgroundElement, justifyContent: "flex-end", paddingHorizontal: EDGE, paddingBottom: 12 }}>
          <Bone w={120} h={28} r={9} />
          <Bone w={170} h={15} style={{ marginTop: 14 }} />
          <Bone w="70%" h={44} r={12} style={{ marginTop: 12 }} />
          <Bone w={96} h={18} style={{ marginTop: 22 }} />
          <View style={{ flexDirection: "row", gap: 9, marginTop: 24 }}>
            <Bone h={54} r={27} style={{ flexShrink: 1 }} />
            <Bone w={54} h={54} r={27} />
            <Bone w={54} h={54} r={27} />
          </View>
        </View>
        <View style={{ height: 60, paddingHorizontal: EDGE, justifyContent: "center" }}>
          <Bone h={4} r={2} />
        </View>
        <View style={{ paddingHorizontal: EDGE, paddingTop: 9 }}>
          <Bone h={54} r={27} />
        </View>
      </Skeleton>
    </WithBack>
  );
}

export function PlanMissing({ title = "We couldn't open that plan", says, onRetry }: { title?: string; says: string; onRetry?: () => void }) {
  const c = useLook().colors;
  return (
    <WithBack>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 36, gap: 10 }}>
        <Body size={17} weight="600" center>
          {title}
        </Body>
        <Body size={15} tone="secondary" center>
          {says}
        </Body>
        {onRetry ? (
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={10} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
            <Body size={16} weight="700" color={c.accent}>
              Try again
            </Body>
          </Pressable>
        ) : null}
      </View>
    </WithBack>
  );
}
