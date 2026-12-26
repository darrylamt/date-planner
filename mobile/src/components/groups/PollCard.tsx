import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Faces } from "./Face";
import { HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { peopleCount, type Person, type RoomMessage } from "../../lib/rooms";

/**
 * A poll in the chat. Tapping a choice votes for it, and tapping it again
 * takes the vote back. Who chose what is there for everybody to see, so it
 * is never a surprise afterwards.
 */
export function PollCard({
  m,
  me,
  people,
  onVote,
  onLongPress,
}: {
  m: RoomMessage;
  me: string;
  people: Record<string, Person>;
  /** Null when nobody can vote just now (the group is archived or not paid for). */
  onVote: ((options: number[]) => void) | null;
  onLongPress: () => void;
}) {
  const c = useTheme();
  const options = m.meta.options ?? [];
  const votes = options.map((_, i) => m.meta.votes?.[i] ?? []);
  const voters = new Set(votes.flat());
  const mine = votes.flatMap((v, i) => (v.includes(me) ? [i] : []));
  const most = Math.max(0, ...votes.map((v) => v.length));
  const open = !m.meta.closed && onVote !== null;

  const tap = (i: number) => {
    if (!open) return;
    void Haptics.selectionAsync();
    if (mine.includes(i)) onVote(mine.filter((x) => x !== i));
    else onVote(m.meta.multiple ? [...mine, i].sort((a, b) => a - b) : [i]);
  };

  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={280}
      style={{ alignSelf: "stretch", maxWidth: 340, borderRadius: radius.card, backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border, padding: space.md + 2, gap: space.sm }}
    >
      <Text variant="headline">{m.meta.question}</Text>
      <Text variant="caption1" tone="secondary" style={{ marginTop: -space.xs }}>
        {m.meta.closed ? "Closed" : m.meta.multiple ? "Pick as many as you like" : "Pick one"}
      </Text>
      {options.map((o, i) => {
        const count = votes[i].length;
        const on = mine.includes(i);
        const leading = count > 0 && count === most;
        return (
          <Pressable
            key={i}
            onPress={() => tap(i)}
            onLongPress={onLongPress}
            delayLongPress={280}
            disabled={!open}
            accessibilityRole={m.meta.multiple ? "checkbox" : "radio"}
            accessibilityState={{ checked: on, disabled: !open }}
            accessibilityLabel={`${o}, ${count} ${count === 1 ? "vote" : "votes"}${count ? `: ${votes[i].map((id) => people[id]?.name ?? "Someone").join(", ")}` : ""}`}
            style={({ pressed }) => ({
              minHeight: 44,
              borderRadius: radius.row,
              overflow: "hidden",
              backgroundColor: c.backgroundSunken,
              borderWidth: 1,
              borderColor: on ? c.accent : "transparent",
              justifyContent: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            {/* How much of the group chose it, filled in behind the words. */}
            <View
              pointerEvents="none"
              style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${voters.size ? Math.round((count / voters.size) * 100) : 0}%`, backgroundColor: leading ? c.accentSoft : c.backgroundSelected }}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm }}>
              <Symbol name={on ? "checkmark.circle.fill" : "circle"} size={19} color={on ? c.accent : c.textTertiary} />
              <Text variant="callout" weight={on || (m.meta.closed && leading) ? "700" : "500"} style={{ flex: 1 }}>
                {o}
              </Text>
              <Faces people={votes[i].map((id) => people[id])} max={3} edge={c.backgroundSunken} />
              {count ? (
                <Text variant="footnote" weight="700" tone="secondary" tabular>
                  {count}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      <Text variant="caption1" tone="tertiary">
        {voters.size ? `${peopleCount(voters.size)} voted. Everybody sees who chose what.` : "Everybody sees who chose what."}
      </Text>
    </Pressable>
  );
}
