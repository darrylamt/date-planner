import { useCallback, useMemo, useState } from "react";
import { Linking, Text as RNText, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body, Display } from "../../src/components/look";
import { Toast } from "../../src/components/Toast";
import { useSendOrShare } from "../../src/components/groups/SendToGroupSheet";
import { DayStrip, Times } from "../../src/components/happening/DayStrip";
import { About, PlaceRow, mapsTo } from "../../src/components/happening/HappeningBelow";
import { HappeningFoot, footHigh } from "../../src/components/happening/HappeningFoot";
import { HappeningTop, RemindButton, filmTop, happeningBar, happeningInk, happeningShape, type Picture } from "../../src/components/happening/HappeningTop";
import { DidNotLoad, HappeningComing, HappeningMissing } from "../../src/components/happening/HappeningWaiting";
import { FilmPosters, Shelf } from "../../src/components/home/Shelves";
import { PhotoViewer } from "../../src/components/plan/PhotoViewer";
import { Fact } from "../../src/components/venue/GoodToKnow";
import { VenueBar, usePast } from "../../src/components/venue/VenueBar";
import { EDGE, lineOf, type TopAction } from "../../src/components/venue/VenueTop";
import { useLook } from "../../src/lib/appearance";
import { useStarring, type Starrable } from "../../src/lib/eventStars";
import { hourSays } from "../../src/lib/events";
import { likelyShowing, outingRound, runtime, useFilms, type FilmShowing } from "../../src/lib/films";
import { time12 } from "../../src/lib/format";
import { fitName } from "../../src/lib/nameFit";
import { shareLink } from "../../src/lib/share";
import { SITE_URL } from "../../src/lib/site";
import { smallPicture } from "../../src/lib/smallPicture";
import { startNewPlan } from "../../src/lib/startPlan";

/**
 * One film at the cinema (owner, 26 Dec 2026: "like venues and events, give
 * movies also a page to tap into", and redrawn with them on 2 Jan 2027): the
 * whole of its poster, and beside it how long it is and what kind; every day
 * and time it is on, without scrolling; and at the foot, an evening planned
 * round the one they picked, and its seats.
 *
 * The price is our own estimate and says so; Silverbird's page has the exact
 * one and the seats. What a film is about is Wikipedia's words, credited, and
 * only where its page is certainly this film.
 */
export default function FilmPage() {
  const { slug, showing } = useLocalSearchParams<{ slug: string; /** The one a reminder was about. */ showing?: string }>();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const top = insets.top;
  const { on, failed, retry } = useFilms();
  const film = on?.films.find((f) => f.slug === slug) ?? null;

  /* ── which showing ── */
  // The one they tapped, or came for; until then, the one most people would want.
  const [tapped, setTapped] = useState<string | null>(showing ?? null);
  const picked: FilmShowing | null = useMemo(() => (film ? (film.showings.find((s) => s.id === tapped) ?? likelyShowing(film)) : null), [film, tapped]);
  const days = useMemo(() => [...new Set((film?.showings ?? []).map((s) => s.date))], [film]);
  const chooseDay = useCallback(
    (day: string) => {
      if (!film) return;
      const there = film.showings.filter((s) => s.date === day);
      // The same hour at the same cinema on the new day, when there is one.
      const same = there.find((s) => s.cinema === picked?.cinema && s.time === picked?.time);
      setTapped((same ?? likelyShowing({ ...film, showings: there }) ?? there[0])?.id ?? null);
    },
    [film, picked]
  );
  const cinemas = useMemo(
    () =>
      (on?.cinemas ?? [])
        .map((x) => ({ ...x, times: (film?.showings ?? []).filter((s) => s.cinema === x.id && s.date === picked?.date).map((s) => ({ id: s.id, says: hourSays(s.time), aloud: `${time12(s.time)}, ${x.name}` })) }))
        .filter((x) => x.times.length),
    [on, film, picked?.date]
  );
  const cinema = on?.cinemas.find((x) => x.id === picked?.cinema) ?? null;

  /* ── the star, and the reminder that comes of it: of one showing ── */
  const [toast, setToast] = useState<string | null>(null);
  const star = useStarring(setToast);
  const what = useMemo<Starrable | null>(() => (picked ? { kind: "showing", id: picked.id, date: picked.date, time: picked.time } : null), [picked]);
  const canStar = star.there && what !== null;
  const starred = Boolean(picked && star.ids.has(picked.id));
  const starredDays = useMemo(() => new Set((film?.showings ?? []).filter((s) => star.ids.has(s.id)).map((s) => s.date)), [film, star.ids]);

  /* ── where everything goes ── */
  const title = film?.title ?? "";
  const narrow = width < 385;
  const fitted = useMemo(() => fitName(title, look.id, width - EDGE * 2, Math.round(width * 0.128)), [title, look.id, width]);
  const poster = film?.poster ?? null;
  const shape = useMemo(() => {
    const { tall } = filmTop(height, top, footHigh(insets.bottom), fitted.lines * lineOf(fitted.size));
    // With no poster, how long it is and the star are in a row under the name.
    return happeningShape(fitted, poster ? tall : tall + 30, { when: false, where: false, row: !poster });
  }, [fitted, top, height, insets.bottom, poster]);
  // "Hindi" is among its kinds and is its language too: said once.
  const genres = useMemo(() => film?.genres.filter((g) => !film.language?.toLowerCase().includes(g.toLowerCase())).slice(0, 3) ?? [], [film]);
  const picture = useMemo<Picture>(() => (poster ? { as: "poster", url: poster } : { as: "none", words: [title, ...genres, "At the cinema"].filter(Boolean) }), [poster, title, genres]);

  /* ── what can be done about it ── */
  const groups = useSendOrShare();
  const share = () => film && groups.offer({ kind: "film", id: film.slug, name: film.title }, () => void shareLink(`${film.title}, at the cinema in Accra, on Duro!`, `${SITE_URL}/film/${film.slug}`));
  const main: TopAction = {
    key: "plan",
    icon: "sparkles",
    label: "Plan around it",
    onPress: () => {
      if (!film || !picked) return;
      const { start, hours } = outingRound(film, picked, cinema?.lead_mins);
      void startNewPlan(undefined, "film", { date: picked.date, start, hours, film: film.slug, showing: picked.id });
    },
  };

  /* ── scrolling ── */
  const y = useSharedValue(0);
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (ev) => void (y.value = ev.contentOffset.y) });
  const ground = happeningBar(shape, top);
  const past = usePast(y, film ? ground - 14 : 1e6);
  const [viewing, setViewing] = useState(false);
  const open = useCallback(() => setViewing(true), []);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // The phone's own clock: dark on gold, until the header is behind it.
  const ink = happeningInk(look.id, picture.as);
  const clock = film && !past ? (ink === "#12100C" ? "dark" : "light") : look.scheme === "dark" ? "light" : "dark";
  const bar = focused ? <StatusBar style={clock} animated /> : null;

  if (!on || !film || !picked) {
    return (
      <>
        {bar}
        {!on && failed ? (
          <DidNotLoad onRetry={retry} />
        ) : !on ? (
          <HappeningComing film />
        ) : (
          <HappeningMissing title="This film isn't showing any more" sub="Cinemas change what's on every Friday." action={{ label: "See what's showing", onPress: () => router.replace("/events?type=movies") }} />
        )}
      </>
    );
  }

  const long = runtime(film.mins);
  const others = on.films.filter((f) => f.slug !== film.slug);
  const trailer = `https://www.youtube.com/results?search_query=${encodeURIComponent([film.title, film.release?.slice(0, 4), "official trailer"].filter(Boolean).join(" "))}`;
  const foot = footHigh(insets.bottom);
  const remind = canStar ? <RemindButton what={what!} on={starred} look={look} photo={false} tight={narrow} onPress={() => star.toggle(what!)} /> : null;
  const words = (s: string, size: number, more?: object) => (
    <RNText maxFontSizeMultiplier={1.15} style={{ fontFamily: "Figtree_600SemiBold", fontSize: size, lineHeight: Math.round(size * 1.34), color: ink, ...more }}>
      {s}
    </RNText>
  );

  return (
    <View style={{ flex: 1, backgroundColor: look.colors.background }}>
      {bar}
      <VenueBar past={past} shape={shape} from={ground} top={top} width={width} y={y} x={x} name={film.title} photo={poster} photos={1} field ink={ink} starred={starred} onStar={canStar ? () => star.toggle(what!) : null} starOver={false} onShare={share} />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        indicatorStyle={look.scheme === "dark" ? "white" : "black"}
        contentContainerStyle={{ paddingBottom: foot + 26 }}
      >
        <HappeningTop
          look={look}
          top={top}
          width={width}
          shape={shape}
          title={film.title}
          fitted={fitted}
          when={null}
          where={null}
          picture={picture}
          y={y}
          onPicture={open}
          beside={
            poster ? (
              <View>
                {long ? (
                  <Display size={narrow ? 29 : 33} weight="800" color={ink} style={{ lineHeight: narrow ? 36 : 41, letterSpacing: -1.1, marginBottom: 2 }}>
                    {long}
                  </Display>
                ) : null}
                {genres.map((g) => (
                  <View key={g}>{words(g, 16)}</View>
                ))}
                {film.language ? words(film.language, 14, { opacity: 0.78, marginTop: 3 }) : null}
                {remind ? <View style={{ marginTop: 16 }}>{remind}</View> : null}
              </View>
            ) : undefined
          }
          row={
            poster ? undefined : (
              <>
                {words([long, ...genres].filter(Boolean).join(" · "), 16, { flexShrink: 1 })}
                {remind}
              </>
            )
          }
        />

        <View style={{ paddingTop: 18 }}>
          <DayStrip days={days} chosen={picked.date} starred={starredDays} onChoose={chooseDay} />
        </View>
        {cinemas.map((k) => (
          <View key={k.id} style={{ paddingTop: 18, paddingHorizontal: EDGE }}>
            <Body size={15} weight="600" tone="secondary" numberOfLines={1} style={{ lineHeight: 20, marginBottom: 10 }}>
              Silverbird, {k.name}
            </Body>
            <Times times={k.times} chosen={picked.id} starred={star.ids} onChoose={(t) => setTapped(t.id)} />
          </View>
        ))}

        {film.about ? <About text={film.about.text} credit={{ says: "From Wikipedia (CC BY-SA)", url: film.about.url }} /> : null}
        {cinema ? <PlaceRow id={cinema.venue_id} name={`Silverbird, ${cinema.name}`} area={cinema.area} photo={null} icon="film" maps={cinema.maps_url ?? mapsTo("Silverbird Cinemas", cinema.name)} /> : null}

        <View style={{ paddingHorizontal: EDGE }}>
          <Fact icon="play.fill" title="Watch the trailer" onPress={() => void Linking.openURL(trailer)} first />
          <Fact icon="ticket" title={`About GHS ${on.price_ghs} each, with snacks`} sub="Our own estimate. Silverbird has the exact price, and can change a time." />
        </View>

        {others.length ? (
          <Shelf title="Also showing" all="/events?type=movies" edge={EDGE}>
            <FilmPosters films={others} edge={EDGE} />
          </Shelf>
        ) : null}
      </Animated.ScrollView>

      <HappeningFoot
        bottom={insets.bottom}
        narrow={narrow}
        main={main}
        tickets={film.url ? { url: film.url, says: "Book seats", aloud: "Book seats on Silverbird's site" } : null}
        onTickets={() => void Linking.openURL(film.url!)}
        others={[]}
      />

      <PhotoViewer images={poster ? [smallPicture(poster, 1080)] : []} start={0} open={viewing} onClose={() => setViewing(false)} alt={film.title} />
      <Toast message={toast} onDone={() => setToast(null)} lift={foot - insets.bottom + 6} />
      {groups.sheet}
    </View>
  );
}
