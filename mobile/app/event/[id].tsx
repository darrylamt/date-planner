import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Text as RNText, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../../src/components/look";
import { PAY_SAFELY_EVENT } from "../../src/components/PaySafely";
import { Toast } from "../../src/components/Toast";
import { useSendOrShare } from "../../src/components/groups/SendToGroupSheet";
import { DayStrip, STRIP, Times } from "../../src/components/happening/DayStrip";
import { About, PlaceRow, mapsTo } from "../../src/components/happening/HappeningBelow";
import { HappeningFoot, footHigh } from "../../src/components/happening/HappeningFoot";
import { HappeningTop, RemindButton, happeningBar, happeningInk, happeningShape, type Picture } from "../../src/components/happening/HappeningTop";
import { DidNotLoad, HappeningComing, HappeningMissing } from "../../src/components/happening/HappeningWaiting";
import { Posters, Shelf, type PosterCard } from "../../src/components/home/Shelves";
import { PhotoViewer } from "../../src/components/plan/PhotoViewer";
import { Fact } from "../../src/components/venue/GoodToKnow";
import { VenueBar, usePast } from "../../src/components/venue/VenueBar";
import { EDGE, SHADOW, type TopAction } from "../../src/components/venue/VenueTop";
import { useLook } from "../../src/lib/appearance";
import { useStarring, type Starrable } from "../../src/lib/eventStars";
import { alsoOn, bookingOf, datesOf, datesSeen, daySays, eventPrice, eventSeen, eventTime, fetchEvent, hourSays, whereSays, wholeSentences, type EventCard, type EventDate, type EventDetail } from "../../src/lib/events";
import { accraToday } from "../../src/lib/films";
import { fold } from "../../src/lib/fold";
import { longDate } from "../../src/lib/format";
import { eventKind } from "../../src/lib/listFacets";
import { fitName } from "../../src/lib/nameFit";
import { useShape } from "../../src/lib/pictureShape";
import { AUDIENCE_BADGE } from "../../src/lib/planConstants";
import { shareLink } from "../../src/lib/share";
import { SITE_URL } from "../../src/lib/site";
import { smallPicture } from "../../src/lib/smallPicture";
import { startNewPlan } from "../../src/lib/startPlan";

/** A poster is taller than it is wide, or near enough. Anything wider is a photo. */
const POSTER = 0.95;
/** How long the other dates are waited for before the page opens without them. */
const WAIT_FOR_DATES = 900;
/** How much of what is under the picture shows over the foot of the screen, so it is seen that there is more. */
const PEEK = 74;

/** The place puts it on itself, and its name is on the page already. */
function isPlace(organiser: string, place: string): boolean {
  const plain = (s: string) => fold(s).replace(/centre/g, "center").replace(/[^a-z0-9]/g, "");
  return plain(place).includes(plain(organiser)) || plain(organiser).includes(plain(place));
}

/** Written large on the colour when nobody sent a picture: what it is like, what it is, and where. */
function wordsOf(e: EventDetail): string[] {
  const all = [...(e.vibe_tags ?? []), e.category === "other" ? "" : eventKind(e.category), e.venue?.name ?? "", e.venue?.area ?? "", e.organiser_name ?? ""];
  const said = [...new Set(all.map((w) => w.replace(/_/g, " ").trim()).filter(Boolean))].map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return said.length > 2 ? said : [...said, e.activity ? "Something to do" : "A night out", "Accra"];
}

/** Ghana keeps GMT all year, so it is this time there wherever the phone is. */
const minutesNow = () => new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clockOf = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/**
 * When an outing round it starts: an hour and a half before, so there is time
 * to eat or get there first (owner, 26 Nov 2026), and never before ten in the
 * morning, nor before now.
 */
function startRound(date: string, time: string | null): string | undefined {
  if (!time) return undefined;
  const at = minutesOf(time);
  const soonest = date === accraToday() ? Math.ceil((minutesNow() + 10) / 15) * 15 : 0;
  return clockOf(Math.min(at, Math.max(at - 90, 600, soonest)));
}

/** "today", "on Saturday", "on 16 January". */
function thatDay(date: string): string {
  const day = daySays(date, null);
  if (day === "Today" || day === "Tomorrow") return day.toLowerCase();
  const far = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${accraToday()}T00:00:00Z`) > 6 * 864e5;
  return `on ${new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", far ? { day: "numeric", month: "long" } : { weekday: "long" })}`;
}

/**
 * One event, or one activity (owner, 2 Jan 2027: "now redesign the event,
 * activity and movie pages").
 *
 * In the order people ask: what is it (its poster or its photo, the whole of
 * the screen), when, where, what does it cost; another day, when it is on
 * several; and at the foot, always in reach, a plan built round it and its
 * tickets. Starring it brings a reminder (lib/eventStars.ts).
 */
export default function EventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const top = insets.top;

  /* ── what it is ── */
  // What the list it was tapped in already read, until it is read again.
  const [e, setE] = useState<EventDetail | null>(() => eventSeen(id));
  const [state, setState] = useState<"reading" | "read" | "gone" | "failed">("reading");
  const [attempt, setAttempt] = useState(0);
  const again = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let on = true;
    setState("reading");
    fetchEvent(id).then(
      (x) => {
        if (!on) return;
        if (x) setE(x);
        setState(x ? "read" : "gone");
      },
      () => on && setState("failed")
    );
    return () => {
      on = false;
    };
  }, [id, attempt]);

  /* ── the days it is on ── */
  const [dates, setDates] = useState<EventDate[] | null>(() => (e ? datesSeen(e) : null));
  const about = useRef(e);
  about.current = e;
  const which = e ? `${e.title}|${e.venue?.id ?? ""}` : null;
  useEffect(() => {
    if (!which) return;
    let on = true;
    // One that could not be read is as if there were only this one.
    const keep = (found: EventDate[]) => on && setDates((was) => (found.length ? found : (was ?? [])));
    const late = setTimeout(() => keep([]), WAIT_FOR_DATES);
    void datesOf(about.current!)
      .catch(() => [])
      .then((found) => {
        clearTimeout(late);
        keep(found);
      });
    return () => {
      on = false;
      clearTimeout(late);
    };
  }, [which]);

  const today = accraToday();
  const [tapped, setTapped] = useState<string | null>(null);
  /** The one on the screen: the day they tapped, or the next one when the day of the link has gone. */
  const shown = useMemo<EventDetail | null>(() => {
    if (!e) return null;
    const other = dates?.find((d) => d.id === tapped) ?? (e.event_date < today ? dates?.[0] : undefined);
    return other ? { ...e, ...other } : e;
  }, [e, dates, tapped, today]);
  const days = useMemo(() => [...new Set((dates ?? []).map((d) => d.event_date))], [dates]);
  const times = useMemo(
    () =>
      (dates ?? [])
        .filter((d) => d.event_date === shown?.event_date && d.start_time)
        .map((d) => ({ id: d.id, says: hourSays(d.start_time!), aloud: eventTime(d.start_time)! })),
    [dates, shown?.event_date]
  );
  const chooseDay = useCallback(
    (day: string) => {
      const there = (dates ?? []).filter((d) => d.event_date === day);
      // The same hour on the new day, when there is one.
      setTapped((there.find((d) => d.start_time === shown?.start_time) ?? there[0])?.id ?? null);
    },
    [dates, shown?.start_time]
  );

  /* ── its picture ── */
  const own = e?.image_url ?? null;
  const maybePoster = own && !e?.activity ? own : null;
  const wide = useShape(maybePoster);
  // Said once. Where its shape was not known in time it is taken for a poster, and a page does not change under somebody when it turns out otherwise.
  const taken = useRef<"poster" | "photo" | null>(null);
  if (maybePoster && wide !== undefined) taken.current ??= (wide ?? 0) < POSTER ? "poster" : "photo";
  const picture = useMemo<Picture | null>(() => {
    if (!e) return null;
    if (maybePoster) return { as: taken.current ?? "poster", url: maybePoster };
    if (own) return { as: "photo", url: own };
    return e.venue?.image_url ? { as: "photo", url: e.venue.image_url, venue: e.venue.id } : { as: "none", words: wordsOf(e) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, own, maybePoster, wide]);

  /* ── the star, and the reminder that comes of it ── */
  const [toast, setToast] = useState<string | null>(null);
  const star = useStarring(setToast);
  const over = Boolean(shown && shown.event_date < today);
  const what = useMemo<Starrable | null>(() => (shown ? { kind: "event", id: shown.id, date: shown.event_date, time: shown.start_time?.slice(0, 5) ?? null } : null), [shown]);
  const canStar = star.there && !over && what !== null;
  const starred = Boolean(shown && star.ids.has(shown.id));
  const starredDays = useMemo(() => new Set((dates ?? []).filter((d) => star.ids.has(d.id)).map((d) => d.event_date)), [dates, star.ids]);

  /* ── what else there is ── */
  const [also, setAlso] = useState<EventCard[]>([]);
  useEffect(() => {
    if (!which) return;
    let on = true;
    void alsoOn(about.current!)
      .catch(() => [])
      .then((found) => on && setAlso(found));
    return () => {
      on = false;
    };
  }, [which]);
  const shelf = useMemo(() => {
    if (!shown || !also.length) return null;
    const same = also.filter((x) => x.date === shown.event_date);
    const near = same.length >= 3;
    const title = `${shown.activity ? "More to do" : near ? "Also" : "Coming up"}${near ? ` ${thatDay(shown.event_date)}` : ""}`;
    const cards: PosterCard[] = (near ? same : also)
      .slice(0, 12)
      .map((x) => ({ id: x.id, title: x.title, price: x.price, place: x.place, poster: x.picture, photo: null, tab: near ? (x.time ? hourSays(x.time) : null) : daySays(x.date, null) }));
    return { title, cards };
  }, [shown, also]);

  /* ── where everything goes, before any of it is drawn ── */
  // The day strip has its room from the start, and keeps it: a class is nearly always on several days, and a party on one.
  const several = days.length > 1;
  const ready = Boolean(e && picture && dates && wide !== undefined);
  const strip = useRef<boolean | null>(null);
  if (ready && strip.current === null) strip.current = several || (!dates!.length && Boolean(e!.activity));
  const title = e?.title ?? "";
  const as = picture?.as ?? "none";
  const tall = Math.round(Math.min(860, Math.max(430, height - footHigh(insets.bottom) - (strip.current ? STRIP + 30 : PEEK))));
  const fitted = useMemo(() => fitName(title, look.id, width - EDGE * 2, Math.round(Math.min(width * (as === "poster" ? 0.128 : 0.146), tall * 0.085))), [title, look.id, width, as, tall]);
  // "Beergarden, Osu" of "Beergarden - Craft Beer | Restaurant": its whole name is further down.
  const where = whereSays(e?.venue ?? null);
  const shape = useMemo(() => happeningShape(fitted, tall, { when: true, where: Boolean(where), row: true }), [fitted, tall, where]);

  /* ── what can be done about it ── */
  const groups = useSendOrShare();
  // A link to it on Duro!, not its ticket page (owner, 26 Nov 2026).
  const share = () => {
    if (!shown) return;
    const time = eventTime(shown.start_time);
    groups.offer({ kind: "event", id: shown.id, name: shown.title }, () => void shareLink(`${shown.title}, ${longDate(shown.event_date)}${time ? ` at ${time}` : ""}, on Duro!`, `${SITE_URL}/e/${shown.id}`));
  };
  const maps = e?.venue ? (e.venue.google_maps_url ?? mapsTo(e.venue.name, e.venue.area)) : null;
  const call = e?.contact_phone ? () => void Linking.openURL(`tel:${e.contact_phone!.replace(/\s/g, "")}`) : null;
  const list = e?.activity ? "/events?type=activities" : "/events";
  const main: TopAction = over
    ? { key: "on", icon: "calendar", label: e?.activity ? "See what there is to do" : "See what's on", onPress: () => router.push(list) }
    : {
        key: "plan",
        icon: "sparkles",
        label: "Plan around it",
        onPress: () => {
          const start = startRound(shown!.event_date, shown!.start_time);
          void startNewPlan(undefined, "event", { date: shown!.event_date, ...(start ? { start } : {}), eventId: shown!.id });
        },
      };
  const book = shown && !over ? bookingOf(shown) : null;
  const others: TopAction[] = [];
  if (!over && call) others.push({ key: "call", icon: "phone", label: "Call the organiser", onPress: call });
  if (!over && maps) others.push({ key: "go", icon: "location", label: "Directions", onPress: () => void Linking.openURL(maps) });

  /* ── scrolling ── */
  const y = useSharedValue(0);
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (ev) => void (y.value = ev.contentOffset.y) });
  const ground = happeningBar(shape, top);
  const past = usePast(y, ready ? ground - 14 : 1e6);
  const [viewing, setViewing] = useState(false);
  const open = useCallback(() => setViewing(true), []);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // The phone's own clock: light on a photo and dark on gold, until the header is behind it.
  const ink = happeningInk(look.id, as);
  const missing = state === "gone" || (state === "failed" && !e);
  const clock = ready && !missing && !past ? (ink === "#12100C" ? "dark" : "light") : look.scheme === "dark" ? "light" : "dark";
  const bar = focused ? <StatusBar style={clock} animated /> : null;

  if (missing || !ready || !e || !shown || !picture) {
    return (
      <>
        {bar}
        {state === "gone" ? (
          <HappeningMissing title="This isn't on any more" sub="It was called off, or taken down." action={{ label: "See what's on", onPress: () => router.replace("/events") }} />
        ) : missing ? (
          <DidNotLoad onRetry={again} />
        ) : (
          <HappeningComing />
        )}
      </>
    );
  }

  const photo = picture.as === "photo";
  const organiser = e.organiser_name && !isPlace(e.organiser_name, e.venue?.name ?? "") ? e.organiser_name : null;
  const time = shown.start_time ? hourSays(shown.start_time) : null;
  const costs = [eventPrice(shown.cost_ghs), AUDIENCE_BADGE[shown.audience ?? "everyone"]].filter(Boolean).join(" · ");
  const url = picture.as === "none" ? null : picture.url;
  const foot = footHigh(insets.bottom);

  return (
    <View style={{ flex: 1, backgroundColor: look.colors.background }}>
      {bar}
      <VenueBar past={past} shape={shape} from={ground} top={top} width={width} y={y} x={x} name={shown.title} photo={url} photos={1} field={!photo} ink={ink} starred={starred} onStar={canStar ? () => star.toggle(what!) : null} starOver={false} onShare={share} />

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
          title={shown.title}
          fitted={fitted}
          when={[daySays(shown.event_date, shown.start_time), time].filter(Boolean).join(", ")}
          where={where}
          picture={picture}
          y={y}
          onPicture={open}
          row={
            <>
              <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={[{ flexShrink: 1, fontFamily: "Figtree_700Bold", fontSize: 19, color: ink }, photo ? SHADOW : null]}>
                {over ? "It's over" : costs || "Price not given"}
              </RNText>
              {canStar ? <RemindButton what={what!} on={starred} look={look} photo={photo} onPress={() => star.toggle(what!)} /> : null}
            </>
          }
        />

        {several ? (
          <View style={{ paddingTop: 18 }}>
            <DayStrip days={days} chosen={shown.event_date} starred={starredDays} onChoose={chooseDay} />
          </View>
        ) : null}
        {times.length > 1 ? (
          <View style={{ paddingTop: 16, paddingHorizontal: EDGE }}>
            <Times times={times} chosen={shown.id} starred={star.ids} onChoose={(t) => setTapped(t.id)} />
          </View>
        ) : null}

        {e.description ? <About text={wholeSentences(e.description)} /> : null}
        {e.venue ? <PlaceRow id={e.venue.id} name={e.venue.name} area={e.venue.area} photo={e.venue.image_url} maps={maps!} /> : null}

        <View style={{ paddingHorizontal: EDGE, paddingTop: 10 }}>
          {shown.reservation_required ? <Fact icon="calendar" title="Book ahead" first /> : null}
          {organiser ? <Fact icon="person.2" title={organiser} sub="Organiser" first={!shown.reservation_required} /> : null}
          {call ? <Fact icon="phone" title="Call the organiser" onPress={call} first={!shown.reservation_required && !organiser} /> : null}
          {call ? (
            <Fact
              icon="checkmark.shield"
              title="Never send money over a call"
              more={
                <Body size={15} tone="secondary" style={{ lineHeight: 21 }}>
                  {PAY_SAFELY_EVENT}
                </Body>
              }
            />
          ) : null}
        </View>

        {shelf ? (
          <Shelf title={shelf.title} all={list} edge={EDGE}>
            <Posters cards={shelf.cards} edge={EDGE} />
          </Shelf>
        ) : null}
      </Animated.ScrollView>

      <HappeningFoot
        bottom={insets.bottom}
        narrow={width < 385}
        main={main}
        tickets={book ? { url: book.url, says: e.activity ? "Book" : "Tickets", aloud: book.label } : null}
        onTickets={() => void Linking.openURL(book!.url)}
        others={others}
      />

      <PhotoViewer images={url ? [smallPicture(url, photo ? 1920 : 1080)] : []} start={0} open={viewing} onClose={() => setViewing(false)} alt={shown.title} />
      <Toast message={toast} onDone={() => setToast(null)} lift={foot - insets.bottom + 6} />
      {groups.sheet}
    </View>
  );
}
