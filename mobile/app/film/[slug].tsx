import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../src/components/Text";
import { ActionBar, Button } from "../../src/components/Button";
import { Symbol } from "../../src/components/Symbol";
import { Bone, Skeleton } from "../../src/components/Skeleton";
import { PressScale, Rise } from "../../src/components/motion";
import { FilmPoster } from "../../src/components/films/FilmPoster";
import { homeBackOption } from "../../src/components/HomeBack";
import { GUTTER, radius, space } from "../../src/theme";
import { useTheme } from "../../src/lib/useTheme";
import { useLook } from "../../src/lib/appearance";
import { time12 } from "../../src/lib/format";
import { startNewPlan } from "../../src/lib/startPlan";
import { shareLink } from "../../src/lib/share";
import { useSendOrShare } from "../../src/components/groups/SendToGroupSheet";
import { SITE_URL } from "../../src/lib/site";
import { dayName, likelyShowing, outingRound, runtime, shortTime, useFilms, type FilmShowing } from "../../src/lib/films";

/**
 * One film at the cinema (owner, 26 Dec 2026: "like venues and events, give
 * movies also a page to tap into"): the poster, what it is, every time it is
 * on at both cinemas, and an evening planned round the one they pick.
 *
 * The price is our own estimate and says so; Silverbird's page has the exact
 * one and the seats. What a film is about is Wikipedia's words, credited, and
 * only where its page is certainly this film.
 */
export default function FilmPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { on, failed, retry } = useFilms();
  const film = on?.films.find((f) => f.slug === slug) ?? null;
  const groups = useSendOrShare();

  // The showing they tapped; until then, the one most people would want.
  const [tapped, setTapped] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const picked: FilmShowing | null = useMemo(
    () => (film ? (film.showings.find((s) => s.id === tapped) ?? likelyShowing(film)) : null),
    [film, tapped]
  );
  const days = useMemo(() => [...new Set((film?.showings ?? []).map((s) => s.date))], [film]);

  if (!on && !failed) {
    return (
      <Skeleton style={{ flex: 1, backgroundColor: c.background, alignItems: "center", paddingTop: space.xl, gap: space.lg }}>
        <Bone w={210} h={315} r={18} />
        <View style={{ alignSelf: "stretch", paddingHorizontal: GUTTER, gap: space.md }}>
          <Bone w="35%" h={12} />
          <Bone w="75%" h={32} />
          <Bone w="55%" h={16} />
          <Bone h={52} r={16} />
          <Bone h={52} r={16} />
        </View>
      </Skeleton>
    );
  }

  if (!film || !picked) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: GUTTER, gap: space.md }}>
        <Stack.Screen options={{ title: "", ...homeBackOption() }} />
        <Text variant="title2">{failed ? "We couldn't load this film" : "This film isn't showing any more"}</Text>
        <Text variant="body" tone="secondary">
          {failed ? "Check your connection and try again." : "Cinemas change what's on every Friday. Here's what is showing now."}
        </Text>
        {failed ? <Button title="Try again" onPress={retry} /> : <Button title="See what's showing" icon="film" onPress={() => router.replace("/events?type=movies")} />}
      </View>
    );
  }

  const shownDay = day && days.includes(day) ? day : picked.date;
  const cinemas = on!.cinemas.filter((x) => film.showings.some((s) => s.cinema === x.id));
  const cinema = on!.cinemas.find((x) => x.id === picked.cinema) ?? null;
  const posterWidth = Math.min(230, Math.round(width * 0.56));
  const heroHeight = Math.round(posterWidth * 1.5) + space.xl * 2;
  const year = film.release?.slice(0, 4);
  const trailer = `https://www.youtube.com/results?search_query=${encodeURIComponent([film.title, year, "official trailer"].filter(Boolean).join(" "))}`;

  const choose = (s: FilmShowing) => {
    void Haptics.selectionAsync();
    setTapped(s.id);
    setDay(s.date);
  };
  const chooseDay = (d: string) => {
    void Haptics.selectionAsync();
    setDay(d);
    // The same hour on the new day when there is one, so the button at the bottom keeps up with what is on screen.
    const there = film.showings.filter((s) => s.date === d);
    const same = there.find((s) => s.cinema === picked.cinema && s.time === picked.time);
    const next = same ?? likelyShowing({ ...film, showings: there }) ?? there[0];
    if (next) setTapped(next.id);
  };
  const planRound = () => {
    const { start, hours } = outingRound(film, picked, cinema?.lead_mins);
    void startNewPlan(undefined, "film", { date: picked.date, start, hours, film: film.slug, showing: picked.id });
  };
  const share = () =>
    groups.offer({ kind: "film", id: film.slug, name: film.title }, () => void shareLink(`${film.title}, at the cinema in Accra, on Duro!`, `${SITE_URL}/film/${film.slug}`));

  const facts = [
    ...(runtime(film.mins) ? [{ icon: "clock" as const, text: runtime(film.mins)! }] : []),
    ...(film.language ? [{ icon: "globe" as const, text: film.language }] : []),
    { icon: "ticket" as const, text: `About GHS ${on!.price_ghs} each, with snacks` },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Share this film" hitSlop={10} onPress={share} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}>
              <Symbol name="square.and.arrow.up" size={17} weight="semibold" color={c.accent} />
            </Pressable>
          ),
          ...homeBackOption(),
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        {/* The whole poster, on a soft wash of itself. */}
        <View style={{ height: heroHeight, alignItems: "center", justifyContent: "center" }}>
          {film.poster ? (
            <Image source={{ uri: film.poster }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: 0.55 }} contentFit="cover" blurRadius={28} accessible={false} />
          ) : null}
          <LinearGradient pointerEvents="none" colors={["transparent", c.background]} locations={[0.35, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
          <Rise distance={12}>
            <View style={{ borderRadius: 18, shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 10, backgroundColor: c.backgroundSelected }}>
              <FilmPoster uri={film.poster} title={film.title} width={posterWidth} corner={18} />
            </View>
          </Rise>
        </View>

        <View style={{ paddingHorizontal: GUTTER, gap: space.sm }}>
          {film.genres.length ? (
            <Text variant="eyebrow" tone="tint" uppercase>
              {film.genres.slice(0, 3).join(" · ")}
            </Text>
          ) : null}
          <Text variant="largeTitle">{film.title}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.xs }}>
            {facts.map((f) => (
              <View
                key={f.text}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
              >
                <Symbol name={f.icon} size={13} color={c.accent} />
                <Text variant="footnote" weight="600">
                  {f.text}
                </Text>
              </View>
            ))}
          </View>

          {film.about ? (
            <View style={{ marginTop: space.md, gap: 6 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={more ? "Show less" : "Show all of it"} onPress={() => setMore((x) => !x)}>
                <Text variant="body" tone="secondary" numberOfLines={more ? undefined : 4}>
                  {film.about.text}
                </Text>
              </Pressable>
              <Text variant="footnote" tone="tertiary" onPress={() => void Linking.openURL(film.about!.url)} accessibilityRole="link">
                From Wikipedia (CC BY-SA)
              </Text>
            </View>
          ) : null}
        </View>

        {/* ── When ── */}
        <Text variant="title2" style={{ paddingHorizontal: GUTTER, marginTop: space.xl }}>
          Pick a time
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: space.md }}>
          {days.map((d) => {
            const mine = d === shownDay;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: mine }}
                onPress={() => chooseDay(d)}
                style={{ paddingHorizontal: space.lg, height: 40, borderRadius: 20, justifyContent: "center", backgroundColor: mine ? c.accent : c.backgroundElement }}
              >
                <Text variant="subheadline" weight="600" style={{ color: mine ? c.background : c.text }}>
                  {dayName(d)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: GUTTER, gap: space.lg, marginTop: space.lg }}>
          {cinemas.map((x) => {
            const times = film.showings.filter((s) => s.cinema === x.id && s.date === shownDay);
            return (
              <View key={x.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                  <Text variant="headline">{x.name}</Text>
                  <Text variant="footnote" tone="secondary">
                    Silverbird
                  </Text>
                </View>
                {times.length ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                    {times.map((s) => {
                      const mine = s.id === picked.id;
                      return (
                        <PressScale
                          key={s.id}
                          to={0.94}
                          accessibilityRole="button"
                          accessibilityState={{ selected: mine }}
                          accessibilityLabel={`${time12(s.time)} at ${x.name}`}
                          onPress={() => choose(s)}
                          style={{
                            minWidth: 86,
                            height: 46,
                            paddingHorizontal: 14,
                            borderRadius: 15,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: mine ? look.primary : look.tile,
                            borderWidth: 1,
                            borderColor: mine ? look.primary : look.tileEdge,
                          }}
                        >
                          <Text variant="body" weight="700" tabular style={{ color: mine ? look.onPrimary : c.text }}>
                            {shortTime(s.time)}
                          </Text>
                        </PressScale>
                      );
                    })}
                  </View>
                ) : (
                  <Text variant="subheadline" tone="secondary">
                    Not showing here on this day.
                  </Text>
                )}
              </View>
            );
          })}
          <Text variant="footnote" tone="tertiary">
            GHS {on!.price_ghs} is our own estimate for a ticket and snacks. Silverbird has the exact price, and can change a time.
          </Text>
        </View>

        {/* ── More about it ── */}
        <View style={{ paddingHorizontal: GUTTER, gap: space.sm, marginTop: space.xl }}>
          <Button title="Watch the trailer" kind="gray" icon="play.fill" onPress={() => void Linking.openURL(trailer)} />
          {cinema?.maps_url ? <Button title={`Directions to ${cinema.name}`} kind="gray" icon="map.fill" onPress={() => void Linking.openURL(cinema.maps_url!)} /> : null}
          {cinema?.venue_id ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/venue/${cinema.venue_id}`)}
              style={{ flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm, padding: space.md, borderRadius: radius.card, backgroundColor: c.backgroundElement }}
            >
              <Symbol name="building.2" size={18} color={c.accent} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">Silverbird, {cinema.name}</Text>
                <Text variant="footnote" tone="secondary">
                  See the cinema
                </Text>
              </View>
              <Symbol name="chevron.right" size={14} color={c.textTertiary} />
            </Pressable>
          ) : null}
          <View style={{ marginTop: space.sm }}>
            <Button title="Everything showing" kind="plain" onPress={() => router.push("/events?type=movies")} />
          </View>
        </View>
      </ScrollView>

      {/* What they have picked, and the two things to do about it: always in reach. */}
      <ActionBar style={{ paddingBottom: Math.max(insets.bottom, space.md) }}>
        <Text variant="footnote" tone="secondary" weight="600" center numberOfLines={1}>
          {[dayName(picked.date), time12(picked.time), cinema?.name].filter(Boolean).join(" · ")}
        </Text>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Button title="Plan around it" icon="sparkles" onPress={planRound} style={{ flex: film.url ? 1.35 : 1 }} />
          {film.url ? <Button title="Book seats" kind="gray" onPress={() => void Linking.openURL(film.url!)} style={{ flex: 1 }} /> : null}
        </View>
      </ActionBar>
      {groups.sheet}
    </View>
  );
}
