import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Button } from "../Button";
import { useTheme } from "../../lib/useTheme";
import { HAIRLINE, radius, space } from "../../theme";
import { EDGE } from "../venue/VenueTop";
import { record } from "../../lib/usage";
import { Symbol } from "../Symbol";
import { reviewAction } from "../../lib/api";
import { ReviewSheet } from "../venue/ReviewSheet";

const key = (slug: string) => `duro.went.${slug}`;

/** Whether its day has passed and nobody has answered on this phone: the plan then opens where the question is. */
export async function wentWaits(slug: string, date: string): Promise<boolean> {
  if (date >= new Date().toISOString().slice(0, 10)) return false;
  return !(await AsyncStorage.getItem(key(slug)).catch(() => null));
}

/**
 * "Did you go?", on a saved plan once its day has passed (usage_events, 0097).
 *
 * The one answer that turns a plan into a visit: what Duro! actually sent a
 * venue, and whether the plan was any good. Asked once per plan on this phone,
 * gone for good once answered, and nothing more than three taps' worth.
 * The evening-after reminder opens the plan here.
 */
export function WentCard({
  slug,
  date,
  firstStop,
  occasion,
  stops = [],
}: {
  slug: string;
  date: string;
  firstStop?: string;
  occasion: string;
  /** The plan's places, to ask "How was it?" about each after "Yes, we went" (0120). */
  stops?: { venueId: string; name: string }[];
}) {
  const c = useTheme();
  const [state, setState] = useState<"hidden" | "ask" | "thanks" | "how">("hidden");
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const [writing, setWriting] = useState<{ venueId: string; name: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const past = date < new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!past) return;
    let active = true;
    AsyncStorage.getItem(key(slug))
      .then((v) => active && !v && setState("ask"))
      .catch(() => active && setState("ask"));
    return () => {
      active = false;
    };
  }, [slug, past]);

  if (state === "hidden") return null;

  const answer = (value: 0 | 1 | 2, word: string) => {
    void Haptics.selectionAsync();
    record("went", { name: slug, value, data: { answer: word, occasion } });
    void AsyncStorage.setItem(key(slug), word).catch(() => undefined);
    // They went: ask how each place was, the day-after review (owner, 6 Dec 2026).
    setState(word === "went" && stops.length ? "how" : "thanks");
  };

  const vote = async (venueId: string, yes: boolean) => {
    void Haptics.selectionAsync();
    setVotes((v) => ({ ...v, [venueId]: yes }));
    const r = await reviewAction({ action: "vote", venueId, wouldReturn: yes });
    if (!r.ok && r.message) setNote(r.message);
  };

  return (
    <View
      style={{
        marginHorizontal: EDGE,
        // Clear of the map above it (owner, 3 Nov 2026).
        marginTop: space.lg,
        marginBottom: space.lg,
        padding: space.lg,
        gap: space.md,
        borderRadius: radius.card,
        backgroundColor: c.backgroundElement,
        borderWidth: HAIRLINE,
        borderColor: c.border,
      }}
    >
      {state === "how" ? (
        <>
          <Text variant="headline">How was it? Would you go back?</Text>
          {stops.map((s) => (
            <View key={s.venueId} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Text variant="body" weight="600" style={{ flex: 1 }} numberOfLines={1}>
                  {s.name}
                </Text>
                {[true, false].map((yes) => {
                  const on = votes[s.venueId] === yes;
                  return (
                    <Pressable
                      key={String(yes)}
                      accessibilityRole="button"
                      accessibilityLabel={`${s.name}: ${yes ? "I'd go back" : "I wouldn't go back"}`}
                      onPress={() => void vote(s.venueId, yes)}
                      style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundSelected }}
                    >
                      <Symbol name={yes ? "hand.thumbsup.fill" : "hand.thumbsdown.fill"} size={16} color={on ? c.textOnBrand : c.text} />
                    </Pressable>
                  );
                })}
              </View>
              <Text variant="footnote" tone="tint" onPress={() => setWriting(s)}>
                Write a few words, and was the price right?
              </Text>
            </View>
          ))}
          {note ? (
            <Text variant="footnote" tone="secondary">
              {note}
            </Text>
          ) : null}
          <Button title="Done" size="medium" kind="gray" onPress={() => setState("thanks")} />
          {writing ? (
            <ReviewSheet
              visible
              venueId={writing.venueId}
              venueName={writing.name}
              planSlug={slug}
              onClose={() => setWriting(null)}
              onSaved={(m) => setNote(m)}
            />
          ) : null}
        </>
      ) : state === "thanks" ? (
        <Text variant="body" tone="secondary">
          Thanks. That helps us plan the next one better.
        </Text>
      ) : (
        <>
          <Text variant="headline">{firstStop ? `Did you make it to ${firstStop}?` : "Did you go?"}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Button title="Yes, we went" size="medium" onPress={() => answer(1, "went")} />
            <Button title="Plans changed" size="medium" kind="gray" onPress={() => answer(2, "changed")} />
            <Button title="We didn't go" size="medium" kind="gray" onPress={() => answer(0, "no")} />
          </View>
        </>
      )}
    </View>
  );
}
