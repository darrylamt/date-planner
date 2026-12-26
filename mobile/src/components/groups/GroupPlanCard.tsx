import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Faces } from "./Face";
import { HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { dayWords, peopleCount, type Person, type PlanBrief } from "../../lib/rooms";

/** What a plan is answered with, in the order the server counts them. */
export const ANSWERS = ["I'm in", "Maybe", "Can't"] as const;

/** "5:30 PM" and "17:30" both as "5:30 pm". */
export function timeWords(at: string): string {
  const m = at.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return at;
  const h = Number(m[1]);
  const pm = m[3] ? /pm/i.test(m[3]) : h >= 12;
  return `${h % 12 || 12}:${m[2]} ${pm ? "pm" : "am"}`;
}

/** In, maybe or can't: three buttons with who chose each. In the card, and under the plan itself. */
export function AnswerRow({
  votes,
  me,
  people,
  onAnswer,
}: {
  votes: string[][] | undefined;
  me: string;
  people: Record<string, Person>;
  onAnswer: ((option: number | null) => void) | null;
}) {
  const c = useTheme();
  const lists = ANSWERS.map((_, i) => votes?.[i] ?? []);
  const mine = lists.findIndex((l) => l.includes(me));
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", gap: space.xs + 2 }}>
        {ANSWERS.map((label, i) => {
          const on = mine === i;
          return (
            <Pressable
              key={label}
              disabled={!onAnswer}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onAnswer?.(on ? null : i);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: !onAnswer }}
              accessibilityLabel={`${label}, ${lists[i].length}`}
              style={({ pressed }) => ({
                flex: 1,
                height: 38,
                borderRadius: radius.pill,
                flexDirection: "row",
                gap: 5,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: on ? c.accent : c.backgroundSunken,
                opacity: !onAnswer && !on ? 0.6 : pressed ? 0.8 : 1,
              })}
            >
              <Text variant="footnote" weight="700" style={{ color: on ? c.textOnBrand : c.text }} numberOfLines={1}>
                {label}
              </Text>
              {lists[i].length ? (
                <Text variant="footnote" weight="700" tabular style={{ color: on ? c.textOnBrand : c.textSecondary }}>
                  {lists[i].length}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {lists[0].length ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Faces people={lists[0].map((id) => people[id])} max={6} size={22} />
          <Text variant="caption1" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
            {`${lists[0].map((id) => (id === me ? "You" : (people[id]?.name.split(" ")[0] ?? "Someone"))).join(", ")} in`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A plan shared with the group, or made in it by Duro: what it is, who is in, and the way into it. */
export function GroupPlanCard({
  plan,
  chosen,
  votes,
  me,
  people,
  onOpen,
  onAnswer,
  onLongPress,
}: {
  plan: PlanBrief;
  chosen: boolean;
  votes: string[][] | undefined;
  me: string;
  people: Record<string, Person>;
  onOpen: () => void;
  onAnswer: ((option: number | null) => void) | null;
  onLongPress?: () => void;
}) {
  const c = useTheme();
  const each = plan.people > 1 ? Math.round(plan.total / plan.people) : 0;
  return (
    <View style={{ alignSelf: "stretch", maxWidth: 340, borderRadius: radius.card, overflow: "hidden", backgroundColor: c.backgroundElement, borderWidth: chosen ? 1.5 : HAIRLINE, borderColor: chosen ? c.accent : c.border }}>
      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onOpen();
        }}
        onLongPress={onLongPress}
        delayLongPress={280}
        accessibilityRole="button"
        accessibilityLabel={`Open the plan ${plan.title}, ${dayWords(plan.date)} from ${timeWords(plan.start)}, ${peopleCount(plan.people)}, about GHS ${plan.total}${chosen ? ". The group has settled on it" : ""}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        {plan.image ? <Image source={{ uri: plan.image }} style={{ width: "100%", height: 124, backgroundColor: c.backgroundSunken }} contentFit="cover" transition={150} /> : null}
        <View style={{ padding: space.md + 2, paddingBottom: space.md, gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            {chosen ? <Symbol name="checkmark.circle.fill" size={14} color={c.accent} /> : null}
            <Text variant="caption1" tone="tint" weight="700" style={{ letterSpacing: 0.6 }}>
              {chosen ? "SETTLED" : "PLAN"}
            </Text>
          </View>
          <Text variant="headline" numberOfLines={2}>
            {plan.title}
          </Text>
          <Text variant="footnote" tone="secondary">
            {`${dayWords(plan.date)} from ${timeWords(plan.start)} · ${peopleCount(plan.people)}`}
          </Text>
          <View style={{ marginTop: space.xs, gap: 2 }}>
            {plan.stops.slice(0, 4).map((s, i) => (
              <View key={i} style={{ flexDirection: "row", gap: space.sm }}>
                <Text variant="footnote" tone="tertiary" tabular style={{ width: 62 }}>
                  {timeWords(s.at)}
                </Text>
                <Text variant="footnote" style={{ flex: 1 }} numberOfLines={1}>
                  {s.name}
                </Text>
              </View>
            ))}
            {plan.stops.length > 4 ? (
              <Text variant="footnote" tone="tertiary">
                and {plan.stops.length - 4} more
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: space.xs }}>
            <Text variant="footnote" weight="700" style={{ flex: 1 }}>
              {`About GHS ${plan.total.toLocaleString("en-GB")}${each ? `, ${each.toLocaleString("en-GB")} each` : ""}`}
            </Text>
            <Text variant="footnote" weight="700" tone="tint">
              Open
            </Text>
            <Symbol name="chevron.right" size={12} color={c.accent} weight="semibold" />
          </View>
        </View>
      </Pressable>
      <View style={{ paddingHorizontal: space.md, paddingBottom: space.md }}>
        <AnswerRow votes={votes} me={me} people={people} onAnswer={onAnswer} />
      </View>
    </View>
  );
}
