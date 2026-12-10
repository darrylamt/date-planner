import { useEffect, useState } from "react";
import { Linking, Modal, Platform, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Symbol } from "../../../src/components/Symbol";
import { GUTTER } from "../../../src/theme";
import { useLook } from "../../../src/lib/appearance";
import { SITE_URL } from "../../../src/lib/site";
import { afterSharing } from "../../../src/lib/review";
import { Body, Display, LookButton, LookScreen, RoundButton } from "../../../src/components/look";
import {
  GUIDES,
  budgetOf,
  dayOf,
  ghsOf,
  guidePath,
  mapsSearch,
  moneyText,
  routeOf,
  type GuideExtra,
  type GuideLink,
  type GuidePhoto,
  type GuideStep,
  type Phrase,
} from "../../../src/lib/guides";

/** Round to the nearest five cedis: these are estimates, not receipts. */
const about = (n: number) => Math.round(n / 5) * 5;

const open = (link: GuideLink) => {
  void Haptics.selectionAsync();
  const url = typeof link.url === "string" ? link.url : Platform.OS === "ios" ? link.url.ios : link.url.other;
  void Linking.openURL(url);
};

/** The extras a reader added, kept per guide on the phone. */
const extrasKey = (slug: string) => `duro.guide.${slug}.extras`;

/**
 * A day-trip guide (src/lib/guides.ts): the photo, what to bring, the day
 * step by step with prices and map buttons, stops the reader can add to it,
 * what it costs in both currencies, and the phrases to get through it. A
 * phrase tapped fills the screen, to show a moto driver or a seller.
 */
export default function GuideScreen() {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const guide = GUIDES[slug ?? ""];
  const [shown, setShown] = useState<Phrase | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  useEffect(() => {
    if (!guide) return;
    let on = true;
    void AsyncStorage.getItem(extrasKey(guide.slug))
      .then((raw) => {
        const ids = raw ? (JSON.parse(raw) as unknown) : [];
        if (on && Array.isArray(ids)) setChosen(ids.filter((x): x is string => typeof x === "string" && guide.extras.some((e) => e.id === x)));
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [guide]);

  if (!guide) {
    return (
      <LookScreen band="none">
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flex: 1, padding: GUTTER, paddingTop: insets.top + 12, gap: 16 }}>
          <RoundButton label="Close" onPress={() => router.back()} filled>
            <Symbol name="xmark" size={16} weight="bold" color={look.onPrimary} />
          </RoundButton>
          <Body size={16}>That guide is not in Trips any more.</Body>
        </View>
      </LookScreen>
    );
  }

  const toggle = (x: GuideExtra) => {
    const next = chosen.includes(x.id) ? chosen.filter((id) => id !== x.id) : [...chosen, x.id];
    void Haptics.impactAsync(chosen.includes(x.id) ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    setChosen(next);
    void AsyncStorage.setItem(extrasKey(guide.slug), JSON.stringify(next)).catch(() => undefined);
  };

  const share = async () => {
    void Haptics.selectionAsync();
    const url = `${SITE_URL}${guidePath(guide)}`;
    try {
      const result = await Share.share({ message: `${guide.share} ${url}`, url });
      if (result.action === Share.sharedAction) void afterSharing();
    } catch {
      // Closing the sheet is not an error worth showing.
    }
  };

  const day = dayOf(guide, chosen);
  const route = routeOf(guide, day);
  const budget = budgetOf(guide, chosen);
  const added = guide.extras.filter((x) => chosen.includes(x.id));
  const heroH = Math.round(width * 1.05);
  const rate = guide.rate.ghsPerCfa;
  const total = (which: "first" | "again") => about(budget.reduce((n, b) => n + (b[which] ? ghsOf(b[which]!, rate) : 0), 0));
  const credits = [guide.hero, ...guide.steps.flatMap((s) => (s.photo ? [s.photo] : [])), ...guide.extras.flatMap((s) => (s.photo ? [s.photo] : []))].map((p) => p.credit);
  const cardW = Math.min(300, width - GUTTER * 2 - 36);

  const section = (title: string, sub?: string) => (
    <View style={{ gap: 4 }}>
      <Display size={24} weight="700">
        {title}
      </Display>
      {sub ? (
        <Body size={14} tone="secondary">
          {sub}
        </Body>
      ) : null}
    </View>
  );

  const pill = (label: string, strong = false) => (
    <View
      key={label}
      style={{
        paddingHorizontal: 12,
        minHeight: 30,
        paddingVertical: 5,
        borderRadius: 15,
        justifyContent: "center",
        backgroundColor: strong ? look.primary : "transparent",
        borderWidth: strong ? 0 : 1,
        borderColor: look.tileEdge,
        alignSelf: "flex-start",
      }}
    >
      <Body size={13} weight="700" color={strong ? look.onPrimary : c.text}>
        {label}
      </Body>
    </View>
  );

  const photo = (p: GuidePhoto, h: number) => (
    <View style={{ gap: 4 }}>
      <Image source={{ uri: p.uri }} style={{ width: "100%", height: h, borderRadius: 18, backgroundColor: look.tile }} contentFit="cover" transition={200} />
      <Body size={10} tone="tertiary" numberOfLines={2}>
        {p.credit}
      </Body>
    </View>
  );

  const linkButton = (l: GuideLink) => (
    <Pressable
      key={l.label}
      accessibilityRole="link"
      accessibilityLabel={l.label}
      onPress={() => open(l)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: look.tileEdge,
        backgroundColor: look.colors.background,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Symbol name={l.icon} size={14} weight="semibold" color={c.accent} />
      <Body size={13} weight="700">
        {l.label}
      </Body>
    </Pressable>
  );

  const linksOf = (s: GuideStep): GuideLink[] => [...(s.place ? [{ label: "Map", icon: "map.fill" as const, url: mapsSearch(s.place) }] : []), ...(s.links ?? [])];

  const step = (s: GuideStep, i: number, last: boolean, extra?: GuideExtra) => {
    const links = linksOf(s);
    return (
      <View key={s.id} style={{ flexDirection: "row", gap: 14 }}>
        {/* The day's line: a dot for each stop, and the rail down to the next. */}
        <View style={{ width: 34, alignItems: "center" }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: extra ? look.colors.background : look.primary,
              borderWidth: extra ? 2 : 0,
              borderColor: look.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Symbol name={s.icon} size={15} weight="semibold" color={extra ? c.accent : look.onPrimary} />
          </View>
          {last ? null : <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: look.tileEdge }} />}
        </View>
        <View style={{ flex: 1, gap: 8, paddingBottom: last ? 0 : 26 }}>
          <View style={{ gap: 2 }}>
            <Body size={12} weight="700" color={c.accent} style={{ letterSpacing: 0.6 }}>
              {`${i + 1} · ${s.when}${extra ? " · ADDED BY YOU" : ""}`.toUpperCase()}
            </Body>
            <Display size={20} weight="700">
              {s.title}
            </Display>
          </View>
          <Body size={15}>{s.body}</Body>
          {s.cost ? pill(s.cost, true) : null}
          {s.tip ? (
            <View style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: 14, backgroundColor: look.tile }}>
              <Symbol name="lightbulb.fill" size={14} color={c.accent} />
              <Body size={13} tone="secondary" style={{ flex: 1 }}>
                {s.tip}
              </Body>
            </View>
          ) : null}
          {s.photo ? photo(s.photo, Math.round((width - GUTTER * 2 - 48) * 0.62)) : null}
          {extra ? (
            <Body size={12} tone="tertiary">
              {extra.priceFrom}
            </Body>
          ) : null}
          {links.length || extra ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {links.map(linkButton)}
              {extra ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Take ${extra.title} out of the day`}
                  onPress={() => toggle(extra)}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, opacity: pressed ? 0.6 : 1 })}
                >
                  <Symbol name="xmark" size={12} weight="bold" color={c.textSecondary} />
                  <Body size={13} weight="700" tone="secondary">
                    {extra.replaces ? "Back to the beach" : "Take it out"}
                  </Body>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  /** An optional stop, as a card in the "Add to your day" row. */
  const extraCard = (x: GuideExtra) => {
    const on = chosen.includes(x.id);
    const where = x.replaces ? `Instead of ${guide.steps.find((s) => s.id === x.replaces)?.title ?? "a stop"}` : `After ${guide.steps.find((s) => s.id === x.after)?.title ?? "a stop"}`;
    return (
      <View
        key={x.id}
        style={{ width: cardW, borderRadius: 24, overflow: "hidden", borderWidth: on ? 2 : 1, borderColor: on ? look.primary : look.tileEdge, backgroundColor: look.tile }}
      >
        <View style={{ height: 150, backgroundColor: "#2A2620" }}>
          {x.photo ? <Image source={{ uri: x.photo.uri }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} /> : null}
          {on ? (
            <View style={{ position: "absolute", top: 10, left: 10, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: look.primary }}>
              <Symbol name="checkmark" size={11} weight="bold" color={look.onPrimary} />
              <Body size={12} weight="700" color={look.onPrimary}>
                In your day
              </Body>
            </View>
          ) : null}
        </View>
        <View style={{ padding: 14, gap: 8, flex: 1 }}>
          <Body size={11} weight="700" color={c.accent} style={{ letterSpacing: 0.5 }}>
            {`${where} · ${x.adds}`.toUpperCase()}
          </Body>
          <Display size={18} weight="700">
            {x.title}
          </Display>
          <Body size={14} tone="secondary" style={{ flex: 1 }}>
            {x.pitch}
          </Body>
          {x.cost ? pill(x.cost) : null}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? `Take ${x.title} out of the day` : `Add ${x.title} to the day`}
              onPress={() => toggle(x)}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                height: 40,
                borderRadius: 20,
                backgroundColor: on ? "transparent" : look.primary,
                borderWidth: on ? 1 : 0,
                borderColor: look.tileEdge,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Symbol name={on ? "checkmark" : "plus"} size={13} weight="bold" color={on ? c.text : look.onPrimary} />
              <Body size={14} weight="700" color={on ? c.text : look.onPrimary}>
                {on ? "Added" : x.replaces ? "Swap it in" : "Add to my day"}
              </Body>
            </Pressable>
            {x.place ? (
              <RoundButton label={`${x.title} on the map`} size={40} onPress={() => open({ label: "Map", icon: "map.fill", url: mapsSearch(x.place!) })}>
                <Symbol name="map.fill" size={15} color={c.accent} />
              </RoundButton>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  const phraseRow = (p: Phrase) => (
    <Pressable
      key={p.text}
      accessibilityRole="button"
      accessibilityLabel={`${p.text}, ${p.means}. Show full screen.`}
      onPress={() => {
        void Haptics.selectionAsync();
        setShown(p);
      }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Body size={17} weight="700">
          {p.text}
        </Body>
        <Body size={13} tone="secondary">
          {`${p.say} · ${p.means}`}
        </Body>
      </View>
      <Symbol name="arrow.up.left.and.arrow.down.right" size={14} color={c.textTertiary} />
    </Pressable>
  );

  return (
    <LookScreen band="none">
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: heroH, backgroundColor: "#2A2620" }}>
          <Image source={{ uri: guide.hero.uri }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={250} />
          <LinearGradient
            colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0)", "rgba(0,0,0,0.8)"]}
            locations={[0, 0.3, 1]}
            style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: GUTTER, paddingBottom: 18, justifyContent: "space-between" }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <RoundButton label="Close" onPress={() => router.back()} filled>
                <Symbol name="xmark" size={16} weight="bold" color={look.onPrimary} />
              </RoundButton>
              <RoundButton label="Share this day trip" onPress={() => void share()} filled>
                <Symbol name="square.and.arrow.up" size={17} weight="bold" color={look.onPrimary} />
              </RoundButton>
            </View>
            <View style={{ gap: 6 }}>
              <View style={{ alignSelf: "flex-start", paddingHorizontal: 12, height: 28, borderRadius: 14, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" }}>
                <Body size={13} weight="700" color="#FFFFFF">
                  {`🇹🇬  ${guide.kicker}`}
                </Body>
              </View>
              <Display size={44} weight="800" color="#FFFFFF">
                {guide.title}
              </Display>
              <Body size={10} color="rgba(255,255,255,0.7)" numberOfLines={1}>
                {guide.hero.credit}
              </Body>
            </View>
          </LinearGradient>
        </View>

        <View style={{ paddingHorizontal: GUTTER, paddingTop: 20, gap: 32 }}>
          <View style={{ gap: 14 }}>
            <Body size={17} weight="500">
              {guide.blurb}
            </Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{guide.chips.map((x) => pill(x))}</View>
          </View>

          <View style={{ gap: 12 }}>
            {section("Before you go")}
            {guide.before.map((b) => (
              <View key={b.title} style={{ flexDirection: "row", gap: 14, padding: 16, borderRadius: 22, borderWidth: 1, borderColor: look.tileEdge, backgroundColor: look.tile }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: look.colors.background, alignItems: "center", justifyContent: "center" }}>
                  <Symbol name={b.icon} size={17} color={c.accent} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Display size={16} weight="700">
                    {b.title}
                  </Display>
                  <Body size={14} tone="secondary">
                    {b.body}
                  </Body>
                </View>
              </View>
            ))}
          </View>

          <View style={{ gap: 18 }}>
            {section("The day", added.length ? "Times are a guide. Your added stops are in it." : "Times are a guide. Prices are what we paid.")}
            <View>{day.map((d, i) => step(d.step, i, i === day.length - 1, d.extra))}</View>
            {linkButton({ label: "The whole day in Google Maps", icon: "map.fill", url: route })}
          </View>

          {guide.extras.length ? (
            <View style={{ gap: 14 }}>
              {section("Add to your day", "More time, or been before? Add a stop and it goes into the day, the map and the costs.")}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardW + 12}
                decelerationRate="fast"
                contentContainerStyle={{ gap: 12, paddingRight: GUTTER }}
                style={{ marginRight: -GUTTER }}
              >
                {guide.extras.map(extraCard)}
              </ScrollView>
            </View>
          ) : null}

          <View style={{ gap: 12 }}>
            {section("What it costs", `At 1,000 CFA ≈ GHS ${Math.round(1000 * rate)}, ${guide.rate.asOf}.`)}
            <View style={{ borderRadius: 22, borderWidth: 1, borderColor: look.tileEdge, backgroundColor: look.tile, overflow: "hidden" }}>
              <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}>
                <View style={{ flex: 1 }} />
                <Body size={12} weight="700" tone="secondary" style={{ width: 92, textAlign: "right" }}>
                  FIRST TIME
                </Body>
                <Body size={12} weight="700" tone="secondary" style={{ width: 92, textAlign: "right" }}>
                  BEEN BEFORE
                </Body>
              </View>
              {budget.map((b) => (
                <View key={b.label} style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderTopWidth: 1, borderTopColor: look.tileEdge }}>
                  <Body size={14} color={b.added ? c.accent : undefined} weight={b.added ? "600" : "400"} style={{ flex: 1 }}>
                    {b.added ? `+ ${b.label}` : b.label}
                  </Body>
                  {(["first", "again"] as const).map((w) => (
                    <Body key={w} size={14} weight="600" tone={b[w] ? undefined : "tertiary"} style={{ width: 92, textAlign: "right" }}>
                      {b[w] ? moneyText(b[w]!) : "—"}
                    </Body>
                  ))}
                </View>
              ))}
              <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 14, gap: 8, borderTopWidth: 1, borderTopColor: look.tileEdge, backgroundColor: look.colors.background }}>
                <Display size={16} weight="700" style={{ flex: 1 }}>
                  About
                </Display>
                {(["first", "again"] as const).map((w) => (
                  <Display key={w} size={16} weight="800" color={c.accent} style={{ width: 92, textAlign: "right" }}>
                    {`GHS ${total(w)}`}
                  </Display>
                ))}
              </View>
            </View>
            <Body size={13} tone="secondary">
              {added.some((x) => x.budget) ? `${guide.pricesFrom} Added stops (+) use prices from other visitors.` : guide.pricesFrom}
            </Body>
          </View>

          <View style={{ gap: 6 }}>
            {section("Say it in French", "Tap a phrase to show it full screen.")}
            {guide.phrases.map((g) => (
              <View key={g.group} style={{ marginTop: 10 }}>
                <Body size={12} weight="700" color={c.accent} style={{ letterSpacing: 0.6 }}>
                  {g.group.toUpperCase()}
                </Body>
                {g.items.map(phraseRow)}
              </View>
            ))}
            <View style={{ marginTop: 10 }}>
              <Body size={12} weight="700" color={c.accent} style={{ letterSpacing: 0.6 }}>
                {`${guide.local.language.toUpperCase()}, SPOKEN ON BOTH SIDES`}
              </Body>
              {guide.local.items.map(phraseRow)}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share this day trip"
            onPress={() => void share()}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 24, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge, opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: look.primary, alignItems: "center", justifyContent: "center" }}>
              <Symbol name="square.and.arrow.up" size={18} weight="bold" color={look.onPrimary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Display size={17} weight="700">
                Going with friends?
              </Display>
              <Body size={14} tone="secondary">
                Send them the day trip.
              </Body>
            </View>
          </Pressable>

          {/* Sources and credits, folded away until somebody wants them (owner, 10 Dec). */}
          <View style={{ borderTopWidth: 1, borderTopColor: look.tileEdge }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: sourcesOpen }}
              accessibilityLabel={sourcesOpen ? "Hide sources and photo credits" : "Show sources and photo credits"}
              onPress={() => {
                void Haptics.selectionAsync();
                setSourcesOpen((o) => !o);
              }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}
            >
              <Body size={13} weight="700" tone="secondary" style={{ flex: 1 }}>
                Sources and photo credits
              </Body>
              <View style={{ transform: [{ rotate: sourcesOpen ? "180deg" : "0deg" }] }}>
                <Symbol name="chevron.down" size={13} weight="semibold" color={c.textSecondary} />
              </View>
            </Pressable>
            {sourcesOpen ? (
              <View style={{ gap: 8, paddingBottom: 8 }}>
                {guide.sources.map((s) => (
                  <Pressable key={s.url} accessibilityRole="link" onPress={() => void Linking.openURL(s.url)} hitSlop={6}>
                    <Body size={12} tone="secondary" style={{ textDecorationLine: "underline" }}>
                      {s.label}
                    </Body>
                  </Pressable>
                ))}
                {credits.map((cr) => (
                  <Body key={cr} size={11} tone="tertiary">
                    {cr}
                  </Body>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: GUTTER,
          paddingTop: 12,
          paddingBottom: insets.bottom + 10,
          backgroundColor: c.background,
          borderTopWidth: 1,
          borderTopColor: look.tileEdge,
        }}
      >
        <LookButton
          label="Open the day in Google Maps"
          onPress={() => {
            void Haptics.selectionAsync();
            void Linking.openURL(route);
          }}
        />
      </View>

      {/* A phrase, big enough to hold up to a moto driver or a seller. */}
      <Modal visible={shown != null} animationType="fade" onRequestClose={() => setShown(null)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => setShown(null)}
          style={{ flex: 1, backgroundColor: c.background, padding: GUTTER, paddingTop: insets.top + 24, justifyContent: "center", gap: 18 }}
        >
          <Display size={52} weight="800" center>
            {shown?.text ?? ""}
          </Display>
          <Body size={18} tone="secondary" center>
            {shown ? `${shown.say} · ${shown.means}` : ""}
          </Body>
          <Body size={13} tone="tertiary" center style={{ marginTop: 24 }}>
            Tap anywhere to close
          </Body>
        </Pressable>
      </Modal>
    </LookScreen>
  );
}
