import { useEffect, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, Text as RNText, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedRef, useAnimatedScrollHandler, type SharedValue } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body, Display, RoundButton } from "../look";
import { Symbol } from "../Symbol";
import { Heading, Line, SwitchLine } from "../profile/Lines";
import { RouteMap } from "../redesign/RouteMap";
import { stopColours } from "../redesign/stopColours";
import { BAR } from "../venue/VenueBar";
import { EDGE } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import type { PlanResponse } from "../../lib/data";
import { ghs } from "../../lib/format";
import { clockSays, factsOf } from "../../lib/stopFacts";
import { HAIRLINE } from "../../theme";
import type { Itinerary } from "../../lib/types";

/*
 * After the last stop: the whole plan on one page. The way between the
 * stops, each of them on a line, what it all comes to, and what there is to
 * do before going. It was all in cards above and below the stops before.
 */

export interface PlanMoney {
  /** Everything, with whatever is picked up on the way. */
  total: number;
  /** When a place has no menu on file, what it could come to. */
  range: { low: number; high: number } | null;
  /** Who is guessed at. */
  guessed: string[];
  budget: number;
  rides: number;
  driving: boolean;
  note: string | null;
}

/**
 * Said from the same number it is judged on. Over when even the middle is;
 * "could go over" when only the top of the range is; and otherwise what is
 * left, counted from the top. It was once judged on the top and counted from
 * the middle, and said "GHS 0 over", in red, on a plan that fits.
 */
export function standing(m: PlanMoney): { says: string; over: boolean } {
  const high = m.range?.high ?? m.total;
  if (m.total > m.budget) return { says: `${ghs(m.total - m.budget)} over`, over: true };
  if (high > m.budget) return { says: `Could go ${ghs(high - m.budget)} over`, over: true };
  return { says: `${ghs(m.budget - high)} left`, over: false };
}

export interface TodoLine {
  key: string;
  icon: Parameters<typeof Line>[0]["icon"];
  title: string;
  sub?: string;
  onPress?: () => void;
  /** For one that is on or off. */
  on?: boolean;
  /** It can be taken off again. */
  onRemove?: () => void;
}

export function WholePlan({
  itinerary,
  i,
  width,
  tall,
  top,
  near,
  current,
  rewind,
  day,
  party,
  money,
  pickup,
  responses,
  before,
  bill,
  after,
  first,
  vibe,
  offer,
  solids,
  onGo,
}: {
  itinerary: Itinerary;
  /** Its place after the stops. */
  i: number;
  width: number;
  tall: number;
  top: number;
  near: boolean;
  current: boolean;
  /** Goes up each time it is asked back to its top. */
  rewind: number;
  day: string;
  /** "for two". */
  party: string;
  money: PlanMoney;
  pickup: { says: string; cost: number } | null;
  responses: PlanResponse[];
  /** What can still be done about it, in groups, each with a heading. */
  before: { heading: string; lines: TodoLine[] }[];
  bill: TodoLine[];
  after: TodoLine[];
  /** "Did you go?", and in a group whose plan it is. */
  first: ReactNode;
  /** Whether it feels as they asked for it to. */
  vibe: ReactNode;
  /** A free week of Pro. */
  offer: ReactNode;
  solids: SharedValue<number[]>;
  onGo: (i: number) => void;
}) {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const [map, setMap] = useState(false);
  const colours = stopColours(look);
  const state = standing(money);
  const scrolled = useAnimatedScrollHandler(
    {
      onScroll: (e) => {
        const now = interpolate(e.contentOffset.y, [2, 22], [0, 1], Extrapolation.CLAMP);
        if (solids.value[i] !== now)
          solids.modify((all) => {
            "worklet";
            all[i] = now;
            return all;
          });
      },
    },
    [i]
  );

  const scroll = useAnimatedRef<Animated.ScrollView>();
  useEffect(() => {
    if (rewind) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [rewind, scroll]);

  const lines = (list: TodoLine[]) =>
    list.map((l) =>
      l.on !== undefined ? (
        <SwitchLine key={l.key} icon={l.icon} title={l.title} sub={l.sub} value={l.on} onChange={() => l.onPress?.()} />
      ) : (
        <Line
          key={l.key}
          icon={l.icon}
          title={l.title}
          sub={l.sub}
          onPress={l.onPress}
          trailing={
            l.onRemove ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Take off: ${l.title}`} onPress={l.onRemove} hitSlop={12}>
                <Symbol name="xmark.circle.fill" size={22} color={c.textTertiary} />
              </Pressable>
            ) : undefined
          }
        />
      )
    );
  const sum = (label: string, says: string) => (
    <View style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, paddingVertical: 12, flexDirection: "row", gap: 14 }}>
      <Body size={16} tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </Body>
      <Body size={16} tone="secondary" style={{ fontVariant: ["tabular-nums"] }}>
        {says}
      </Body>
    </View>
  );

  return (
    <View accessibilityElementsHidden={!current} importantForAccessibility={current ? "auto" : "no-hide-descendants"} style={{ width, height: tall, backgroundColor: c.background }}>
      <Animated.ScrollView
        ref={scroll}
        onScroll={scrolled}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        scrollsToTop={current}
        directionalLockEnabled
        contentContainerStyle={{ paddingTop: top + BAR, paddingBottom: 30 }}
      >
        {/* A picture of the way here. On an iPhone a tap has the real one, to move about in. */}
        <Pressable disabled={Platform.OS !== "ios"} accessibilityRole={Platform.OS === "ios" ? "button" : "image"} accessibilityLabel="Map of the plan" onPress={() => setMap(true)} style={{ height: 206, overflow: "hidden" }}>
          <View pointerEvents="none">{near ? <RouteMap itinerary={itinerary} height={206} /> : null}</View>
          <LinearGradient pointerEvents="none" colors={[c.background, `${c.background}00`]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 34 }} />
          <LinearGradient pointerEvents="none" colors={[`${c.background}00`, c.background]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 44 }} />
        </Pressable>

        <View style={{ paddingHorizontal: EDGE, paddingTop: 12, paddingBottom: 18 }}>
          <Body size={15} weight="600" tone="secondary">
            {[day, party].filter(Boolean).join("  ·  ")}
          </Body>
          <Display size={31} weight="800" style={{ lineHeight: 36, letterSpacing: -1.1, marginTop: 3 }}>
            {itinerary.title}
          </Display>
          {itinerary.personal_summary ? (
            <Body size={15} tone="secondary" style={{ marginTop: 7, lineHeight: 21 }}>
              {itinerary.personal_summary}
            </Body>
          ) : null}
        </View>

        {first}

        {responses.map((r, n) => (
          <View key={`${r.updated_at}-${n}`} style={{ marginHorizontal: EDGE, paddingBottom: 14, flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <Symbol name={r.answer === "in" ? "checkmark.circle.fill" : "xmark.circle"} size={22} color={r.answer === "in" ? c.accent : c.textSecondary} />
            <View style={{ flex: 1 }}>
              <Body size={17} weight="700" style={{ lineHeight: 22 }}>
                {`${r.name ?? "Your guest"} ${r.answer === "in" ? "is in" : "can't make it"}`}
              </Body>
              {r.note ? (
                <Body size={15} tone="secondary">
                  {`"${r.note}"`}
                </Body>
              ) : null}
            </View>
          </View>
        ))}

        {itinerary.stops.map((s, n) => {
          const f = factsOf(s);
          const mark = colours[n % 3];
          return (
            <Pressable
              key={`${s.venue_id}-${n}`}
              accessibilityRole="button"
              accessibilityLabel={`Stop ${n + 1}, ${f.title}, ${clockSays(s.arrival_time)}, ${f.price}`}
              onPress={() => {
                void Haptics.selectionAsync();
                onGo(n);
              }}
              style={({ pressed }) => ({ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, minHeight: 64, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 13, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: mark.bg, alignItems: "center", justifyContent: "center" }}>
                <RNText allowFontScaling={false} style={{ fontFamily: "Figtree_700Bold", fontSize: 15, color: mark.fg }}>
                  {String(n + 1)}
                </RNText>
              </View>
              <View style={{ flex: 1 }}>
                <Body size={17} weight="600" numberOfLines={1} style={{ lineHeight: 22 }}>
                  {f.title}
                </Body>
                <Body size={15} tone="secondary" numberOfLines={1} style={{ lineHeight: 20 }}>
                  {[clockSays(s.arrival_time), s.area].filter(Boolean).join("  ·  ")}
                </Body>
              </View>
              <Body size={16} weight="600" style={{ fontVariant: ["tabular-nums"] }}>
                {Number(s.est_cost_ghs) > 0 || f.price === "Free" ? f.price.replace("About ", "") : ""}
              </Body>
            </Pressable>
          );
        })}
        {pickup ? sum(pickup.says, ghs(pickup.cost)) : null}
        {money.driving || itinerary.stops.length < 2 ? null : sum("Rides between them", `About ${ghs(money.rides)}`)}

        <View style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, paddingTop: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <Display size={money.range ? 23 : 29} weight="800" numberOfLines={1} style={{ letterSpacing: -0.9, lineHeight: 36, flexShrink: 1 }}>
              {money.range ? `${ghs(money.range.low)} to ${ghs(money.range.high).replace("GHS ", "")}` : ghs(money.total)}
            </Display>
            <Body size={15} weight="700" color={state.over ? c.danger : c.success} style={{ lineHeight: 30 }}>
              {state.says}
            </Body>
          </View>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: c.backgroundSelected, overflow: "hidden", marginTop: 8 }}>
            <View style={{ width: `${money.budget > 0 ? Math.min(100, (money.total / money.budget) * 100) : 0}%`, height: 5, borderRadius: 3, backgroundColor: state.over ? c.danger : c.accent }} />
          </View>
          {money.guessed.length ? (
            <Body size={14} tone="secondary" style={{ marginTop: 10, lineHeight: 20 }}>
              {`${money.guessed.join(" and ")} ${money.guessed.length > 1 ? "are" : "is"} an estimate.`}
            </Body>
          ) : null}
          {[money.note, itinerary.notice].filter(Boolean).map((said) => (
            <Body key={said} size={14} tone="secondary" style={{ marginTop: 10, lineHeight: 20 }}>
              {said}
            </Body>
          ))}
        </View>

        {vibe}
        {before
          .filter((b) => b.lines.length)
          .map((b) => (
            <View key={b.heading}>
              <Heading>{b.heading}</Heading>
              {lines(b.lines)}
            </View>
          ))}
        {bill.length ? (
          <>
            <Heading>The bill</Heading>
            {lines(bill)}
          </>
        ) : null}
        {offer}
        {after.length ? <View style={{ marginTop: 30 }}>{lines(after)}</View> : null}
        <Body size={13} tone="tertiary" style={{ marginHorizontal: EDGE, marginTop: 14 }}>
          {money.driving ? "Prices can change. No Uber or Bolt fares in this total." : "Prices can change. Rides are an estimate."}
        </Body>
      </Animated.ScrollView>

      {Platform.OS === "ios" ? (
        <Modal visible={map} animationType="slide" onRequestClose={() => setMap(false)}>
          <WholeMap itinerary={itinerary} top={insets.top} onClose={() => setMap(false)} />
        </Modal>
      ) : null}
    </View>
  );
}

function WholeMap({ itinerary, top, onClose }: { itinerary: Itinerary; top: number; onClose: () => void }) {
  const c = useLook().colors;
  const [high, setHigh] = useState(0);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }} onLayout={(e) => setHigh(e.nativeEvent.layout.height)}>
      {high ? <RouteMap itinerary={itinerary} height={high} /> : null}
      <View style={{ position: "absolute", right: 16, top: top + 4, borderRadius: 22, backgroundColor: c.background }}>
        <RoundButton label="Close the map" onPress={onClose}>
          <Symbol name="xmark" size={17} weight="semibold" color={c.text} />
        </RoundButton>
      </View>
    </View>
  );
}
