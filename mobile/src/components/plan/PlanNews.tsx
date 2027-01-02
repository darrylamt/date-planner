import { Pressable, View } from "react-native";
import { Body } from "../look";
import { Rise } from "../motion";
import { Symbol } from "../Symbol";
import { useLook } from "../../lib/appearance";

/**
 * What a plan had to do differently from what was asked ("There was not enough
 * in Osu alone, so this plan also uses Labone."). Said over the first stop as
 * it opens, until it is closed or swiped on from, because it explains the plan
 * they are looking at; after that it is with the total, on the last page.
 */
export function PlanNews({ says, top, onClose }: { says: string; /** Under the plan's own bar. */ top: number; onClose: () => void }) {
  const c = useLook().colors;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", zIndex: 4, left: 12, right: 12, top: top + 2 }}>
      <Rise distance={-10} delay={350}>
        <View
          accessibilityLiveRegion="polite"
          style={{ flexDirection: "row", borderRadius: 20, backgroundColor: c.background, paddingLeft: 17, shadowColor: "#000000", shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}
        >
          <Body size={15} weight="500" style={{ flex: 1, lineHeight: 21, paddingVertical: 14 }}>
            {says}
          </Body>
          <Pressable accessibilityRole="button" accessibilityLabel="Close this note" onPress={onClose} style={({ pressed }) => ({ width: 48, height: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.55 : 1 })}>
            <Symbol name="xmark" size={15} weight="bold" color={c.textSecondary} />
          </Pressable>
        </View>
      </Rise>
    </View>
  );
}
