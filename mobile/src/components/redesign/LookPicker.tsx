import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useAppearance, useLook } from "../../lib/appearance";
import { KENTE, LOOK_CHOICES, type LookChoice } from "../../lib/looks";
import { Body } from "../look";

const TALL = 112;
/** Under each picture, where its own name is too long to go. */
const SHORT: Partial<Record<LookChoice, string>> = { sky: "Day & night" };

/** A page as it is in that look: its colour across the top with a name on it, and a few lines under. */
function Page({ id }: { id: LookChoice }) {
  if (id === "sky")
    return (
      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* The same page twice, the left of it by day and the right of it by night. */}
        <View style={{ width: "50%", overflow: "hidden" }}>
          <View style={{ width: "200%", flex: 1 }}>
            <Page id="daylight" />
          </View>
        </View>
        <View style={{ width: "50%", overflow: "hidden" }}>
          <View style={{ width: "200%", flex: 1, marginLeft: "-100%" }}>
            <Page id="night" />
          </View>
        </View>
      </View>
    );
  const at = {
    kente: { page: KENTE.black, top: [KENTE.gold, KENTE.gold] as const, name: KENTE.black, line: "rgba(247, 241, 227, 0.3)", button: KENTE.gold },
    night: { page: "#0C0A16", top: ["#6D4BC9", "#2A1A55"] as const, name: "#F5F3FF", line: "rgba(245, 243, 255, 0.28)", button: "#FFB547" },
    daylight: { page: "#FFFFFF", top: ["#E11D48", "#E11D48"] as const, name: "#FFFFFF", line: "rgba(11, 11, 15, 0.16)", button: "#0B0B0F" },
  }[id];
  return (
    <View style={{ flex: 1, backgroundColor: at.page }}>
      <LinearGradient colors={at.top} style={{ height: 50, justifyContent: "flex-end", padding: 9, gap: 4 }}>
        <View style={{ width: 38, height: 8, borderRadius: 3, backgroundColor: at.name }} />
      </LinearGradient>
      {id === "kente" ? (
        <View style={{ flexDirection: "row", height: 3 }}>
          {[KENTE.gold, KENTE.green, KENTE.red, KENTE.gold, KENTE.green, KENTE.red].map((c, i) => (
            <View key={i} style={{ flex: i % 3 ? 1 : 2, backgroundColor: c }} />
          ))}
        </View>
      ) : null}
      <View style={{ padding: 9, gap: 6 }}>
        <View style={{ width: "88%", height: 5, borderRadius: 2.5, backgroundColor: at.line }} />
        <View style={{ width: "62%", height: 5, borderRadius: 2.5, backgroundColor: at.line }} />
      </View>
      <View style={{ position: "absolute", left: 9, right: 9, bottom: 9, height: 12, borderRadius: 6, backgroundColor: at.button }} />
    </View>
  );
}

/**
 * The look, chosen from a small picture of a page in each (redesign, 3 Nov
 * 2026; side by side since 1 Jan 2027). Every screen works the same in all of
 * them, and the one this is on changes as it is tapped.
 */
export function LookPicker() {
  const look = useLook();
  const c = look.colors;
  const { choice, setLook } = useAppearance();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 9 }}>
      {LOOK_CHOICES.map((l) => {
        const on = choice === l.id;
        return (
          <Pressable
            key={l.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${l.title}. ${l.sub}`}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              setLook(l.id);
            }}
            style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 7, transform: [{ scale: pressed ? 0.97 : 1 }] })}
          >
            <View style={{ alignSelf: "stretch", padding: 3, borderRadius: 20, borderWidth: 2.5, borderColor: on ? c.accent : "transparent" }}>
              <View style={{ height: TALL, borderRadius: 14, overflow: "hidden" }}>
                <Page id={l.id} />
                {/* Its edge, where a page is the colour of the one it is on. */}
                <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 14, borderWidth: 1, borderColor: look.tileEdge }} />
              </View>
            </View>
            <Body size={13} weight={on ? "700" : "600"} tone={on ? "primary" : "secondary"} numberOfLines={1} style={{ lineHeight: 18 }}>
              {SHORT[l.id] ?? l.title}
            </Body>
          </Pressable>
        );
      })}
    </View>
  );
}
