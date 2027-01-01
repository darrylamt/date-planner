import { View, type ViewStyle } from "react-native";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { EDGE } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import { KENTE, type LookId } from "../../lib/looks";

/** The card in each look, what is written on it, and the button on it. */
const CARD: Record<LookId, { fill: string; ink: string; button: string; onButton: string }> = {
  kente: { fill: KENTE.green, ink: KENTE.cream, button: KENTE.cream, onButton: KENTE.black },
  night: { fill: "#4B3099", ink: "#F5F3FF", button: "#F5F3FF", onButton: "#170F2B" },
  daylight: { fill: "#0B0B0F", ink: "#FFFFFF", button: "#FFFFFF", onButton: "#0B0B0F" },
};
/** More than this is not a row of dots. */
const DOTS = 10;

export interface Allowance {
  tier: "free" | "pro";
  remaining: number;
  allowance: number;
}

/**
 * Duro Pro, on somebody's own page: how many free messages they have left, or
 * that it is theirs. It opens what Pro is, signed in or not: nobody has to
 * register to see what it costs or to buy it (App Review, 5.1.1(v)).
 */
export function ProCard({ allowance, onPress, style }: { /** Undefined while it is read, and null where there is none to read. */ allowance: Allowance | null | undefined; onPress: () => void; style?: ViewStyle }) {
  const look = useLook();
  const card = CARD[look.id];
  const reading = allowance === undefined;
  const pro = allowance?.tier === "pro";
  const left = allowance?.remaining ?? 0;
  const of = allowance?.allowance ?? 0;
  // Short enough for one line beside the button on the smallest phone.
  const says = reading ? " " : pro ? "You have it" : allowance ? `${left || "No"} free message${left === 1 ? "" : "s"} left` : "Chat more with Durobot";
  return (
    <PressScale
      to={0.98}
      accessibilityRole="button"
      accessibilityLabel={`Duro Pro. ${says.trim()}`}
      onPress={onPress}
      style={[{ marginHorizontal: EDGE, marginTop: 14, borderRadius: 24, backgroundColor: card.fill, paddingLeft: 20, paddingRight: 18, paddingVertical: 17, flexDirection: "row", alignItems: "center", gap: 14 }, style]}
    >
      <View style={{ flex: 1 }}>
        <Display size={23} weight="800" color={card.ink} style={{ lineHeight: 29, letterSpacing: -0.8 }}>
          Duro Pro
        </Display>
        <Body size={15} weight="500" color={card.ink} style={{ lineHeight: 20, opacity: 0.86 }}>
          {says}
        </Body>
        {/* Their room is kept while they are counted: nearly everybody has them. */}
        {reading || (allowance && !pro && of <= DOTS) ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", gap: 6, marginTop: 9, height: 10 }}>
            {Array.from({ length: of }, (_, i) => (
              <View key={i} style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: card.ink, backgroundColor: i < left ? card.ink : "transparent", opacity: i < left ? 1 : 0.5 }} />
            ))}
          </View>
        ) : null}
      </View>
      {/* Nothing is offered until it is known that they do not have it. */}
      {reading ? null : pro ? (
        <Symbol name="chevron.right" size={15} weight="semibold" color={card.ink} />
      ) : (
        <View style={{ height: 40, borderRadius: 20, paddingHorizontal: 17, justifyContent: "center", backgroundColor: card.button }}>
          <Body size={15} weight="700" color={card.onButton} style={{ lineHeight: 20 }}>
            Get Pro
          </Body>
        </View>
      )}
    </PressScale>
  );
}
