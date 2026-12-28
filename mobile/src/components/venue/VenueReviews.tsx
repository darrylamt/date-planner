import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Button } from "../Button";
import { useTheme } from "../../lib/useTheme";
import { chooseAction, notice } from "../../lib/pop";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { fetchVenueReviews, reviewAction, type VenueReview, type VenueReviews as Data } from "../../lib/api";
import { ReviewSheet } from "./ReviewSheet";

const SHOWN = 3;
const PRICE_LABEL: Record<string, string> = { yes: "Price about right", higher: "Cost more than listed", lower: "Cost less than listed" };

/*
 * On a venue's page (0120, owner 6 Dec 2026): "Would you go back?" as a
 * thumbs up or down with the score, then the most useful reviews, each with
 * up and down votes, and Report or Block (Apple's rules for anything people
 * post). Writing one opens ReviewSheet. Signed-out people can read; voting
 * and writing ask them to sign in.
 */
export function VenueReviews({ venueId, venueName, signedIn }: { venueId: string; venueName: string; signedIn: boolean }) {
  const c = useTheme();
  const [data, setData] = useState<Data | null>(null);
  const [all, setAll] = useState(false);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => void fetchVenueReviews(venueId).then(setData), [venueId]);
  useEffect(load, [load]);

  const needSignIn = () =>
    notice("Sign in first", "Votes and reviews need an account, so each person counts once.", [
      { text: "Not now", style: "cancel" },
      { text: "Sign in", onPress: () => router.push("/login") },
    ]);

  async function vote(wouldReturn: boolean) {
    if (!signedIn) return needSignIn();
    void Haptics.selectionAsync();
    const r = await reviewAction({ action: "vote", venueId, wouldReturn });
    if (!r.ok) return notice("Not counted yet", r.message ?? "Try again in a moment.");
    setData((d) => (d ? { ...d, myVote: wouldReturn, score: r.score ?? d.score } : d));
  }

  async function react(rev: VenueReview, value: 1 | -1) {
    if (!signedIn) return needSignIn();
    if (rev.mine) return;
    const next = rev.myReact === value ? 0 : value;
    void Haptics.selectionAsync();
    setData((d) =>
      d
        ? {
            ...d,
            reviews: d.reviews.map((x) =>
              x.id !== rev.id
                ? x
                : {
                    ...x,
                    myReact: next,
                    ups: x.ups - (x.myReact === 1 ? 1 : 0) + (next === 1 ? 1 : 0),
                    downs: x.downs - (x.myReact === -1 ? 1 : 0) + (next === -1 ? 1 : 0),
                  },
            ),
          }
        : d,
    );
    await reviewAction({ action: "react", reviewId: rev.id, value: next });
  }

  function more(rev: VenueReview) {
    if (rev.mine) {
      chooseAction({
        title: "Your review",
        from: "touch",
        actions: [
          { text: "Edit", icon: "pencil", onPress: () => setWriting(true) },
          { text: "Delete", icon: "trash", destructive: true, onPress: () => void reviewAction({ action: "delete", reviewId: rev.id }).then(load) },
        ],
      });
      return;
    }
    if (!signedIn) return needSignIn();
    chooseAction({
      title: `Review by ${rev.author}`,
      from: "touch",
      actions: [
        {
          text: "Report it",
          sub: "The team reads every one",
          icon: "flag.fill",
          onPress: () =>
            chooseAction({
              title: "What's wrong with it?",
              actions: ["Abuse or an attack", "Made-up or false", "Spam or advertising", "Not about this place"].map((reason) => ({
                text: reason,
                onPress: () => void reviewAction({ action: "report", reviewId: rev.id, reason }).then((r) => setNote(r.message ?? "Thanks. The team will look at it.")),
              })),
            }),
        },
        {
          text: `Block ${rev.author}`,
          sub: "You won't see their reviews",
          icon: "hand.raised.fill",
          destructive: true,
          onPress: () =>
            void reviewAction({ action: "block", reviewId: rev.id }).then((r) => {
              setNote(r.message ?? "You won't see their reviews again.");
              load();
            }),
        },
      ],
    });
  }

  const mine = data?.reviews.find((r) => r.mine) ?? null;
  const shown = (data?.reviews ?? []).slice(0, all ? undefined : SHOWN);
  const s = data?.score;

  return (
    <View style={{ paddingHorizontal: GUTTER, gap: space.md }}>
      <Text variant="title2">Would you go back?</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="headline">
            {!s ? "No votes yet" : s.percent < 0 ? `${s.votes} vote${s.votes === 1 ? "" : "s"} so far` : `${s.percent}% would go back`}
          </Text>
          <Text variant="footnote" tone="secondary">
            {s && s.percent >= 0 ? `${s.votes} votes` : "Been here? Say if you'd go back."}
          </Text>
        </View>
        {[true, false].map((yes) => {
          const on = data?.myVote === yes;
          return (
            <Pressable
              key={String(yes)}
              accessibilityRole="button"
              accessibilityLabel={yes ? "I'd go back" : "I wouldn't go back"}
              accessibilityState={{ selected: on }}
              onPress={() => void vote(yes)}
              style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundElement }}
            >
              <Symbol name={yes ? "hand.thumbsup.fill" : "hand.thumbsdown.fill"} size={20} color={on ? c.textOnBrand : c.text} />
            </Pressable>
          );
        })}
      </View>

      {note ? (
        <Text variant="footnote" tone="secondary">
          {note}
        </Text>
      ) : null}

      {shown.map((r) => (
        <View key={r.id} style={{ padding: space.md, gap: 6, borderRadius: radius.card, backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Text variant="subheadline" weight="600" style={{ flex: 1 }}>
              {r.author}
              {r.visited ? <Text variant="footnote" tone="tint">{"  "}Went with Duro!</Text> : null}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="More" hitSlop={10} onPress={() => more(r)}>
              <Symbol name="ellipsis" size={18} color={c.textSecondary} />
            </Pressable>
          </View>
          <Text variant="body">{r.body}</Text>
          {r.priceRight ? (
            <Text variant="footnote" tone="secondary">
              {PRICE_LABEL[r.priceRight]}
            </Text>
          ) : null}
          {!r.mine ? (
            <View style={{ flexDirection: "row", gap: space.lg, marginTop: 2 }}>
              {([1, -1] as const).map((v) => (
                <Pressable key={v} accessibilityRole="button" accessibilityLabel={v === 1 ? "Useful" : "Not useful"} onPress={() => void react(r, v)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Symbol name={v === 1 ? "arrow.up" : "arrow.down"} size={14} color={r.myReact === v ? c.accent : c.textSecondary} weight="semibold" />
                  <Text variant="footnote" style={{ color: r.myReact === v ? c.accent : c.textSecondary }}>
                    {v === 1 ? r.ups : r.downs}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}

      {(data?.reviews.length ?? 0) > SHOWN && !all ? (
        <Button title={`See all ${data!.reviews.length} reviews`} kind="plain" onPress={() => setAll(true)} />
      ) : null}
      <Button
        title={mine ? "Edit your review" : "Write a review"}
        kind="gray"
        icon="square.and.pencil"
        onPress={() => (signedIn ? setWriting(true) : needSignIn())}
      />

      <ReviewSheet
        visible={writing}
        venueId={venueId}
        venueName={venueName}
        initial={mine ? { body: mine.body, priceRight: mine.priceRight } : null}
        onClose={() => setWriting(false)}
        onSaved={(m) => {
          setNote(m);
          load();
        }}
      />
    </View>
  );
}
