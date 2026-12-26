import { Linking, View } from "react-native";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { SITE_URL } from "../../lib/site";

/**
 * What somebody agrees to by starting or joining a group, said before the
 * button that does it. App Review asks that people using an app to talk agree
 * to terms with no tolerance for abuse (1.2), and to be told, before it
 * happens, that their words go to another company's AI (5.1.2(i)).
 */
export function Agreement({ verb }: { verb: "start" | "join" }) {
  const c = useTheme();
  const line = (icon: "hand.raised.fill" | "sparkles", text: React.ReactNode) => (
    <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
      <Symbol name={icon} size={16} color={c.accent} />
      <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: space.md, padding: space.lg, borderRadius: radius.card, backgroundColor: c.backgroundSunken }}>
      {line(
        "hand.raised.fill",
        "Be decent. No threats, hate, harassment or sexual content about anyone under 18. Anyone can report a message or block a person, and we act on reports within a day."
      )}
      {line(
        "sparkles",
        "When somebody writes @Duro, the group's recent messages, with first names, are sent to Anthropic, whose AI model Claude writes the answer. Without @Duro, nothing is."
      )}
      <Text variant="caption1" tone="tertiary">
        By {verb === "start" ? "starting" : "joining"} you agree to our{" "}
        <Text variant="caption1" weight="700" tone="tint" onPress={() => void Linking.openURL(`${SITE_URL}/terms`)} accessibilityRole="link">
          Terms
        </Text>{" "}
        and{" "}
        <Text variant="caption1" weight="700" tone="tint" onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)} accessibilityRole="link">
          Privacy Policy
        </Text>
        .
      </Text>
    </View>
  );
}
