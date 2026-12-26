import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Text } from "../src/components/Text";
import { Button } from "../src/components/Button";
import { Wheel, type WheelHandle } from "../src/components/fun/Wheel";
import { PeopleEditor } from "../src/components/fun/PeopleEditor";
import { useReducedMotion } from "../src/components/motion";
import { GUTTER, space, Spacing, type as typeScale } from "../src/theme";
import { useTheme } from "../src/lib/useTheme";
import { isMe, rememberNames, rememberedNames, startingNames } from "../src/lib/people";
import { afterSharing } from "../src/lib/review";
import { billSource } from "../src/lib/bill";
import { Sprite } from "../src/components/redesign/Sprite";
import { Confetti } from "../src/components/redesign/Confetti";
import { SITE_URL } from "../src/lib/site";

const COIN = require("../assets/3d/coin-sheet.png");
const COIN_SIZE = 76;

// Links people see go to the site's own name (site.ts).
const WEB_URL = SITE_URL;

/**
 * Who pays: everybody's name on a wheel, one spin, no arguing.
 *
 * A joke tool, and a friendly one: no money moves and nothing is kept but
 * the names, on this phone, for next time. The result is made to be sent
 * to the group chat, which is the point of it.
 *
 * The answer comes up in the title, straight above the pointer everybody is
 * watching, in room kept for it: it used to push in under the wheel, below
 * the fold on a small phone, and shove the button down as it came.
 */
export default function WhoPays() {
  const c = useTheme();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ count?: string }>();
  const wheel = useRef<WheelHandle>(null);

  const [names, setNames] = useState<string[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  // Pushed the wheel, but not so that it counts: said until they do.
  const [nudged, setNudged] = useState(false);
  // A finger on the wheel keeps the page still, or a flick would scroll it.
  const [touching, setTouching] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  // Confetti when the wheel has spoken (Confetti.tsx).
  const [fire, setFire] = useState(0);

  useEffect(() => {
    // From a group outing's plan, everyone's real names; otherwise the ones this phone remembers.
    const fromPlan = billSource()?.names;
    if (fromPlan?.length) setNames(fromPlan);
    else void rememberedNames().then((saved) => setNames(startingNames(saved, Number(params.count) || 2)));
  }, [params.count]);

  function started() {
    setWinner(null);
    setNudged(false);
    setSpinning(true);
    void rememberNames(names);
  }

  function landed(at: number) {
    const who = names[at];
    setSpinning(false);
    setWinner(who);
    AccessibilityInfo.announceForAccessibility(isMe(who) ? "You pay" : `${who} pays`);
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: reduced ? 1 : 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: false }).start(() => pop.setValue(1));
    setFire((f) => f + 1);
  }

  async function share() {
    if (!winner) return;
    const result = await Share.share({
      message: `The wheel has spoken: ${isMe(winner) ? "I'm paying" : `${winner} pays`} tonight 💸\n\nSpun on Duro!${WEB_URL ? ` ${WEB_URL}/get` : ""}`,
    });
    if (result.action === Share.sharedAction) void afterSharing();
  }

  const size = Math.min(width - GUTTER * 2, 340);
  const ready = names.length >= 2;
  const answer = winner ? (isMe(winner) ? "You pay" : `${winner} pays`) : null;
  // Whole, however long the name: smaller to stay on one line beside the coin, over two when that would be small.
  const fits = answer ? (width - GUTTER * 2 - COIN_SIZE - space.md) / (answer.length * 0.56) : typeScale.display.fontSize;
  const big = fits >= 27 ? Math.min(typeScale.display.fontSize, fits) : Math.min(25, fits * 1.75);

  return (
    <>
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ paddingBottom: space.xxxl }} scrollEnabled={!touching} keyboardShouldPersistTaps="handled">
      {/* As tall with the answer in it as without, so nothing below it moves. */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: space.md,
          paddingHorizontal: GUTTER,
          paddingTop: space.md,
          minHeight: space.md + typeScale.display.lineHeight + Spacing.two + typeScale.body.lineHeight * 2,
        }}
      >
        <Animated.View style={{ flex: 1, transform: [{ scale: winner ? pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) : 1 }] }}>
          <Text variant="display" numberOfLines={2} style={answer ? { fontSize: big, lineHeight: big * 1.1, letterSpacing: -big * 0.025 } : undefined}>
            {answer ?? "Who pays?"}
          </Text>
          <Text variant="body" tone="secondary" style={{ marginTop: Spacing.two }}>
            {answer ? "The wheel has spoken." : "Everybody goes on the wheel. One spin, and the wheel decides. No appeals."}
          </Text>
        </Animated.View>
        {/* A gold coin, flipping (Blender, assets/3d). */}
        {winner ? (
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Sprite source={COIN} size={COIN_SIZE} fps={30} />
          </Animated.View>
        ) : null}
      </View>

      <View style={{ alignItems: "center", marginTop: space.md }}>
        <Wheel
          ref={wheel}
          labels={ready ? names : ["…", "…"]}
          size={size}
          disabled={!ready}
          onStart={started}
          onLand={landed}
          onNudge={() => setNudged(true)}
          onTouch={setTouching}
        />
      </View>

      <View style={{ paddingHorizontal: GUTTER, marginTop: space.xl, gap: space.md }}>
        <Button
          title={spinning ? "Spinning…" : winner ? "Spin again" : "Spin the wheel"}
          icon="arrow.clockwise"
          disabled={spinning || !ready}
          onPress={() => wheel.current?.spin()}
        />
        {/* The same height with a line of help in it as with the buttons, for the same reason. */}
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }}>
          {winner ? (
            <>
              <Button title="Tell the group" icon="square.and.arrow.up" kind="tinted" size="medium" onPress={() => void share()} />
              <Button title="Split it instead" kind="gray" size="medium" onPress={() => router.push("/split")} />
            </>
          ) : (
            <Text variant="footnote" tone={nudged ? "tint" : "secondary"} weight={nudged ? "600" : undefined} center>
              {nudged ? "Too gentle to count. Give it a proper push." : "Flick the wheel, either way, or tap it."}
            </Text>
          )}
        </View>
      </View>

      <View
        style={{ paddingHorizontal: GUTTER, marginTop: space.xl, gap: space.sm, opacity: spinning ? 0.45 : 1 }}
        // Nobody gets on or off while it is going round.
        pointerEvents={spinning ? "none" : "auto"}
      >
        <Text variant="footnote" weight="600" tone="secondary">
          WHO'S ON THE WHEEL
        </Text>
        <PeopleEditor
          names={names}
          onChange={(next) => {
            setNames(next);
            setWinner(null);
          }}
        />
        <Text variant="caption1" tone="tertiary">
          Names stay on this phone, for next time.
        </Text>
      </View>
    </ScrollView>
    <Confetti fire={fire} />
    </>
  );
}
