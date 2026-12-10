import { useState } from "react";
import { Linking, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Symbol } from "../../../src/components/Symbol";
import { GUTTER } from "../../../src/theme";
import { useLook } from "../../../src/lib/appearance";
import { Body, Display, LookButton, LookScreen, RoundButton } from "../../../src/components/look";
import { GUIDES, ghsOf, mapsRoute, moneyText, type GuideLink, type GuidePhoto, type GuideStep, type Phrase } from "../../../src/lib/guides";

/** Round to the nearest five cedis: these are estimates, not receipts. */
const about = (n: number) => Math.round(n / 5) * 5;

const open = (link: GuideLink) => {
  void Haptics.selectionAsync();
  const url = typeof link.url === "string" ? link.url : Platform.OS === "ios" ? link.url.ios : link.url.other;
  void Linking.openURL(url);
};

/**
 * A day-trip guide (src/lib/guides.ts): the photo, what to bring, the day
 * step by step with prices and map buttons, what it costs in both currencies,
 * and the phrases to get through it. A phrase tapped fills the screen, to
 * show a moto driver or a seller.
 */
export default function GuideScreen() {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const guide = GUIDES[slug ?? ""];
  const [shown, setShown] = useState<Phrase | null>(null);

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

  const heroH = Math.round(width * 1.05);
  const rate = guide.rate.ghsPerCfa;
  const total = (which: "first" | "again") => about(guide.budget.reduce((n, b) => n + (b[which] ? ghsOf(b[which]!, rate) : 0), 0));
  const credits = [guide.hero, ...guide.steps.flatMap((s) => (s.photo ? [s.photo] : []))].map((p) => p.credit);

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
        height: 30,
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

  const step = (s: GuideStep, i: number, last: boolean) => (
    <View key={s.title} style={{ flexDirection: "row", gap: 14 }}>
      {/* The day's line: a numbered dot, and the rail down to the next. */}
      <View style={{ width: 34, alignItems: "center" }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: look.primary, alignItems: "center", justifyContent: "center" }}>
          <Symbol name={s.icon} size={15} weight="semibold" color={look.onPrimary} />
        </View>
        {last ? null : <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: look.tileEdge }} />}
      </View>
      <View style={{ flex: 1, gap: 8, paddingBottom: last ? 0 : 26 }}>
        <View style={{ gap: 2 }}>
          <Body size={12} weight="700" color={c.accent} style={{ letterSpacing: 0.6 }}>
            {`${i + 1} · ${s.when}`.toUpperCase()}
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
        {s.links?.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{s.links.map(linkButton)}</View> : null}
      </View>
    </View>
  );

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
            <RoundButton label="Close" onPress={() => router.back()} filled>
              <Symbol name="xmark" size={16} weight="bold" color={look.onPrimary} />
            </RoundButton>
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
            {section("The day", "Times are a guide. Prices are what we paid.")}
            <View>{guide.steps.map((s, i) => step(s, i, i === guide.steps.length - 1))}</View>
            {linkButton({ label: "The whole day in Google Maps", icon: "map.fill", url: mapsRoute(guide.route) })}
          </View>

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
              {guide.budget.map((b) => (
                <View key={b.label} style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderTopWidth: 1, borderTopColor: look.tileEdge }}>
                  <Body size={14} style={{ flex: 1 }}>
                    {b.label}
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
              {guide.pricesFrom}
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

          <View style={{ gap: 8 }}>
            <Body size={12} weight="700" tone="secondary" style={{ letterSpacing: 0.6 }}>
              SOURCES AND PHOTOS
            </Body>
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
            void Linking.openURL(mapsRoute(guide.route));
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
