import { memo, useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { EDGE } from "./VenueTop";
import { useLook } from "../../lib/appearance";
import { chooseAction, notice } from "../../lib/pop";
import { HAIRLINE } from "../../theme";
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
export const VenueReviews = memo(function VenueReviews({ venueId, venueName, signedIn }: { venueId: string; venueName: string; signedIn: boolean }) {
  const c = useLook().colors;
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
  // Nothing is said of a score nobody has given yet: the question is enough.
  const score = !s?.votes ? null : s.percent < 0 ? `${s.votes} vote${s.votes === 1 ? "" : "s"} so far` : `${s.percent}% would go back, of ${s.votes}`;

  return (
    <View style={{ marginHorizontal: EDGE, marginTop: 20, borderRadius: 24, backgroundColor: c.backgroundElement, paddingHorizontal: 18, paddingVertical: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Display size={21} weight="800" style={{ lineHeight: 27, letterSpacing: -0.7 }}>
            Would you go back?
          </Display>
          {score ? (
            <Body size={14} tone="secondary" style={{ lineHeight: 19, marginTop: 1 }}>
              {score}
            </Body>
          ) : null}
        </View>
        {[true, false].map((yes) => {
          const on = data?.myVote === yes;
          return (
            <PressScale
              key={String(yes)}
              to={0.9}
              accessibilityRole="button"
              accessibilityLabel={yes ? "I'd go back" : "I wouldn't go back"}
              accessibilityState={{ selected: on }}
              onPress={() => void vote(yes)}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundSelected }}
            >
              <Symbol name={yes ? (on ? "hand.thumbsup.fill" : "hand.thumbsup") : on ? "hand.thumbsdown.fill" : "hand.thumbsdown"} size={18} color={on ? c.textOnBrand : c.text} />
            </PressScale>
          );
        })}
      </View>

      {note ? (
        <Body size={14} tone="secondary" style={{ lineHeight: 19, marginTop: 10 }}>
          {note}
        </Body>
      ) : null}

      {shown.map((r) => (
        <View key={r.id} style={{ marginTop: 14, paddingTop: 14, borderTopWidth: HAIRLINE, borderTopColor: c.borderStrong, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Body size={15} weight="600" style={{ flex: 1 }}>
              {r.author}
              {r.visited ? (
                <Body size={13} weight="600" color={c.accent}>
                  {"  "}Went with Duro!
                </Body>
              ) : null}
            </Body>
            <Pressable accessibilityRole="button" accessibilityLabel="More" hitSlop={12} onPress={() => more(r)} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
              <Symbol name="ellipsis" size={18} color={c.textSecondary} />
            </Pressable>
          </View>
          <Body size={15}>{r.body}</Body>
          {r.priceRight ? (
            <Body size={13} tone="secondary">
              {PRICE_LABEL[r.priceRight]}
            </Body>
          ) : null}
          {!r.mine ? (
            <View style={{ flexDirection: "row", gap: 20, marginTop: 3 }}>
              {([1, -1] as const).map((v) => (
                <Pressable key={v} accessibilityRole="button" accessibilityLabel={v === 1 ? "Useful" : "Not useful"} onPress={() => void react(r, v)} hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Symbol name={v === 1 ? "arrow.up" : "arrow.down"} size={14} color={r.myReact === v ? c.accent : c.textSecondary} weight="semibold" />
                  <Body size={13} weight="600" color={r.myReact === v ? c.accent : c.textSecondary}>
                    {String(v === 1 ? r.ups : r.downs)}
                  </Body>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}

      {(data?.reviews.length ?? 0) > SHOWN && !all ? (
        <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setAll(true)} style={({ pressed }) => ({ marginTop: 14, opacity: pressed ? 0.6 : 1 })}>
          <Body size={15} weight="600">{`See all ${data!.reviews.length} reviews`}</Body>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        hitSlop={{ top: 6, bottom: 10, left: 6, right: 6 }}
        onPress={() => (signedIn ? setWriting(true) : needSignIn())}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 7, marginTop: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Symbol name="pencil" size={15} weight="medium" color={c.accent} />
        <Body size={15} weight="600" color={c.accent}>
          {mine ? "Edit your review" : "Write a review"}
        </Body>
      </Pressable>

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
});
