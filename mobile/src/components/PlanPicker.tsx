import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "./Text";
import { Symbol } from "./Symbol";
import { radius, space } from "../theme";
import { useTheme } from "../lib/useTheme";
import { useLook } from "../lib/appearance";
import { daysOf, type Offer } from "../lib/purchases";

/**
 * What it costs, on both pay screens: Pro (chat/Paywall.tsx) and the group
 * plan (groups/GroupPlanSheet.tsx).
 *
 * One length on sale is its price, large. Two or more (yearly beside monthly,
 * owner, 27 Dec 2026) are a row each to choose between, longest first and
 * already chosen, as on the website.
 *
 * What is charged is the largest figure in its row, always. What a year comes
 * to by the month is an aside and says "about": App Review turns down a plan
 * that leads with the price of a month nobody is billed for (3.1.2).
 */
export function PlanPicker({
  offers,
  chosen,
  onChoose,
  disabled = false,
  tint,
}: {
  offers: Offer[];
  chosen: Offer;
  onChoose: (offer: Offer) => void;
  /** While one of them is being bought. */
  disabled?: boolean;
  /** The colours of what is being sold: Pro is gold. The look's own when left out. */
  tint?: { edge: string; wash: string; pill: string; onPill: string };
}) {
  const c = useTheme();
  const look = useLook();

  if (offers.length < 2) {
    const start = chosen.trialDays > 0 ? { price: "Free", span: `for ${daysOf(chosen.trialDays)}` } : chosen.intro ? { price: chosen.intro.priceString, span: `for the first ${chosen.intro.span}` } : null;
    return (
      <View style={{ alignItems: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.xs }}>
          <Text variant="title1" weight="800">
            {start ? start.price : chosen.priceString}
          </Text>
          <Text variant="subheadline" tone="secondary">
            {start ? start.span : `per ${chosen.period}`}
          </Text>
        </View>
        {start ? (
          <Text variant="footnote" tone="secondary" style={{ marginTop: 2 }}>
            {`then ${chosen.priceString} per ${chosen.period}`}
          </Text>
        ) : null}
      </View>
    );
  }

  const t = tint ?? { edge: c.accent, wash: c.accentSoft, pill: look.primary, onPill: look.onPrimary };
  return (
    <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
      {offers.map((o) => {
        const on = o.period === chosen.period;
        const start = o.trialDays > 0 ? `${daysOf(o.trialDays)} free first` : o.intro ? `${o.intro.priceString} for the first ${o.intro.span}` : null;
        const aside = [start, o.perMonth ? `about ${o.perMonth} a month` : null].filter(Boolean).join(", ");
        return (
          <Pressable
            key={o.period}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              onChoose(o);
            }}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled }}
            accessibilityLabel={[`${o.name}, ${o.priceString} ${o.each}`, aside, o.saves ? `saves ${o.saves} percent` : null].filter(Boolean).join(", ")}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space.md,
              padding: space.md,
              borderRadius: radius.row,
              // The same width chosen or not, so nothing shifts on a tap.
              borderWidth: 2,
              borderColor: on ? t.edge : look.tileEdge,
              backgroundColor: on ? t.wash : "transparent",
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Symbol name={on ? "checkmark.circle.fill" : "circle"} size={22} color={on ? t.edge : c.textTertiary} />
            {/* The price sits beside the name, or under it where there is no room: a long currency, large text, a small phone. */}
            <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.md, rowGap: 4 }}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 132, gap: 2 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.sm, rowGap: 2 }}>
                  <Text variant="headline">{o.name}</Text>
                  {o.saves ? (
                    <View style={{ backgroundColor: t.pill, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text variant="caption2" weight="700" style={{ color: t.onPill }}>
                        {`Save ${o.saves}%`}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {aside ? (
                  <Text variant="footnote" tone="secondary">
                    {aside.charAt(0).toUpperCase() + aside.slice(1)}
                  </Text>
                ) : null}
              </View>
              <View style={{ marginLeft: "auto", alignItems: "flex-end" }}>
                <Text variant="title3" weight="800" tabular>
                  {o.priceString}
                </Text>
                <Text variant="caption1" tone="secondary">
                  {o.each}
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
