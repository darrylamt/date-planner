import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Animated, { runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AiConsentSheet } from "../../src/components/AiConsentSheet";
import { HeardFromCard } from "../../src/components/HeardFromCard";
import { GroupsHome } from "../../src/components/groups/GroupsHome";
import { AnswerSheet, LAST_CITY, type Asking } from "../../src/components/home/AnswerSheet";
import { DecemberCard, DecemberSky } from "../../src/components/home/December";
import { DraftRow, inProgress } from "../../src/components/home/DraftRow";
import { AskButton, GoButton, HomeHero, Tags, type HeroPage, type Tag } from "../../src/components/home/HomeHero";
import { HomeTop, type Mode } from "../../src/components/home/HomeTop";
import { Featured, Films, ShelvesComing, ThingsToDo, Tiles, WaysIn, WhatsOn } from "../../src/components/home/Shelves";
import { Display, KenteBand, LookScreen } from "../../src/components/look";
import { TripsHome } from "../../src/components/redesign/TripsHome";
import { CandyCaneBand } from "../../src/components/season/Christmas";
import { GUTTER, TAB_BAR } from "../../src/theme";
import { countSavedPlans, fetchProfile } from "../../src/lib/account";
import { getAiConsent, setAiConsent } from "../../src/lib/aiConsent";
import { useLook } from "../../src/lib/appearance";
import { fetchAllowance } from "../../src/lib/chat";
import { loadDraft, type Draft } from "../../src/lib/draft";
import { useGroups } from "../../src/lib/groupList";
import { fromSite, homeKept, useHomeFeed } from "../../src/lib/homeFeed";
import { nextKept, nextPlans, nextUp, type NextPlan } from "../../src/lib/homeNext";
import { HOME_OCCASIONS, clock, homeInputs, moneyWords, whenWords, whereWords, type Mine } from "../../src/lib/homePlan";
import { PARTY_RULES } from "../../src/lib/planConstants";
import { useSeason } from "../../src/lib/season";
import { smallPicture } from "../../src/lib/smallPicture";
import { planFromHome, startNewPlan } from "../../src/lib/startPlan";
import type { Occasion } from "../../src/lib/types";

/** Set once a first plan is saved: "How did you hear about Duro!?" waits for it (HeardFromCard). */
const FIRST_SAVE_KEY = "duro.firstSave.v1";
/** What they were last planning for, so Home opens on it. */
const LAST_FOR = "duro.home.for.v1";
/** The ones people come back for. A birthday is once a year: the next time, Home opens on a date night again. */
const USUAL: Occasion[] = ["date_night", "first_date", "friend_outing", "solo_day", "family_day"];
/** The page for a plan they already have. */
const THEIRS = "plan";

/** Across the photo, and in the row of names under it. */
const WORDS: Partial<Record<Occasion, { word: string; name: string }>> = {
  date_night: { word: "Date\nnight", name: "Date night" },
  first_date: { word: "First\ndate", name: "First date" },
  friend_outing: { word: "Friends\nout", name: "Friends out" },
  birthday: { word: "Birthday", name: "Birthday" },
  solo_day: { word: "A day to\nmyself", name: "A day to myself" },
  family_day: { word: "Family\nday", name: "Family day" },
  anniversary: { word: "Anniversary", name: "Anniversary" },
  celebration: { word: "Celebration", name: "Celebration" },
};

const minuteOf = (t: number) => Math.floor(t / 60_000) * 60_000;

/** The minute it is, while somebody is looking: "On tonight" and the tags keep up with the clock. */
function useMinute(on: boolean): number {
  const [minute, setMinute] = useState(() => minuteOf(Date.now()));
  useEffect(() => {
    if (!on) return;
    const tick = () => setMinute(minuteOf(Date.now()));
    tick();
    const t = setInterval(tick, 20_000);
    const sub = AppState.addEventListener("change", (s) => s === "active" && tick());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [on]);
  return minute;
}

/**
 * Home, redesigned (owner, 1 Jan 2027, of three layouts shown to them: "wow
 * these look really good").
 *
 * A photo of somewhere real for each kind of outing, and every answer a plan
 * needs already given on it, so one tap builds the plan. Each answer is a tag
 * that can be changed. Under the photo: what is on, pictures first.
 */
export default function Home() {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { season } = useSeason();
  const christmas = season === "christmas";

  const [picked, setMode] = useState<Mode>("outings");
  // Groups are there for whoever they are open to, and nobody else sees the word (groupList.ts).
  const { open: groupsOpen, rooms, refresh: refreshGroupList } = useGroups();
  const mode: Mode = picked === "groups" && !groupsOpen ? "outings" : picked;
  const unread = rooms.some((r) => r.unread > 0 && !r.muted && !r.archived);

  const { feed, failed } = useHomeFeed();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [me, setMe] = useState<{ avatarUrl: string | null; initial: string } | null>(null);
  const [pro, setPro] = useState(false);
  const [saved, setSaved] = useState(false);
  const [focused, setFocused] = useState(false);
  const minute = useMinute(focused);

  /* ── what the photo is for, and the answers on it ── */
  const [at, setAt] = useState<string>("date_night");
  const [mine, setMine] = useState<Mine>({});
  const [theirs, setTheirs] = useState<NextPlan[]>([]);
  const [asking, setAsking] = useState<Asking | null>(null);
  // Once they have moved the photo themselves on this visit, nothing that arrives late moves it again.
  const touched = useRef(false);
  const usual = useRef<string>("date_night");
  // What was kept on the phone is read before the words are painted, so they are not painted twice.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      homeKept,
      AsyncStorage.getItem(LAST_FOR).catch(() => null),
      AsyncStorage.getItem(LAST_CITY).catch(() => null),
      nextKept(),
    ]).then(([, last, city, kept]) => {
      if (!active) return;
      if (last && USUAL.includes(last as Occasion)) {
        usual.current = last;
        setAt(last);
      }
      if (city) setMine((m) => ({ city, ...m }));
      if (nextUp(kept, new Date())) {
        setTheirs(kept);
        setAt(THEIRS);
      }
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setFocused(true);
      touched.current = false;
      // Asked again on coming back to Home, when what is known is old enough: groups may have opened to them since.
      void refreshGroupList();
      void loadDraft().then((d) => active && setDraft(d));
      void fetchProfile()
        .then((p) => active && setMe(p?.email ? { avatarUrl: p.avatarUrl, initial: (p.displayName ?? "").slice(0, 1).toUpperCase() } : null))
        .catch(() => undefined);
      void fetchAllowance()
        .then((a) => active && setPro(a?.tier === "pro"))
        .catch(() => undefined);
      void nextPlans().then((plans) => active && plans && setTheirs(plans));
      void (async () => {
        if (await AsyncStorage.getItem(FIRST_SAVE_KEY).catch(() => null)) return active && setSaved(true);
        if (!(await countSavedPlans().catch(() => 0))) return;
        await AsyncStorage.setItem(FIRST_SAVE_KEY, "1").catch(() => undefined);
        if (active) setSaved(true);
      })();
      return () => {
        active = false;
        setFocused(false);
      };
    }, [refreshGroupList])
  );

  const now = useMemo(() => new Date(minute), [minute]);
  const next = useMemo(() => nextUp(theirs, now), [theirs, now]);

  // A plan for tonight takes the first page as it arrives, unless they are already somewhere else.
  const hadNext = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (next && !hadNext.current && !touched.current) setAt(THEIRS);
    if (!next && at === THEIRS) setAt(usual.current);
    hadNext.current = Boolean(next);
  }, [next, ready, at]);

  const scenes = feed?.scenes;
  const pages = useMemo(() => {
    const out: HeroPage[] = HOME_OCCASIONS.map((id) => {
      const scene = scenes?.find((s) => s.for === id);
      return { id, ...WORDS[id]!, photo: scene ? fromSite(scene.image) : null, place: scene ? { id: scene.venue, name: scene.name } : null };
    });
    if (next) {
      const of = next.pictured;
      // The tag under the word already names the next stop, so the photo is only named when it is of another.
      out.unshift({ id: THEIRS, word: next.word, name: next.word, photo: of?.image ? smallPicture(of.image, 1920) : null, place: of && of !== next.stop ? { id: of.venue, name: of.name } : null });
    }
    return out;
  }, [scenes, next]);
  const shown = pages.some((p) => p.id === at) ? at : usual.current;

  const moveTo = useCallback((id: string) => {
    touched.current = true;
    setAt(id);
    if (!USUAL.includes(id as Occasion)) return;
    usual.current = id;
    void AsyncStorage.setItem(LAST_FOR, id).catch(() => undefined);
  }, []);

  const occasion = shown === THEIRS ? null : (shown as Occasion);
  const inputs = useMemo(() => homeInputs(occasion ?? "date_night", mine, now), [occasion, mine, now]);

  /* ── building it ── */
  const [askingAi, setAskingAi] = useState(false);
  const aiAnswer = useRef<((allowed: boolean) => void) | null>(null);
  const starting = useRef(false);
  const plan = (then: "build" | "more") => {
    // One tap, one plan, however fast they tap.
    if (starting.current) return;
    starting.current = true;
    setTimeout(() => (starting.current = false), 900);
    void planFromHome(inputs, then, async () => {
      if (then === "more" || (await getAiConsent()) !== null) return true;
      // Asked once, here, before the first plan: the building screen then has nothing in its way.
      const allowed = await new Promise<boolean>((resolve) => {
        aiAnswer.current = resolve;
        setAskingAi(true);
      });
      await setAiConsent(allowed ? "granted" : "declined");
      // Once its sheet is down: two things moving at once is how a screen gets stuck.
      await new Promise((r) => setTimeout(r, 350));
      return true;
    });
  };

  const openPlan = () => next && router.push(`/plan/${next.plan.slug}`);
  const tags: Tag[] = occasion
    ? [
        ...(PARTY_RULES[occasion].fixed
          ? []
          : [{ id: "people", icon: "person.2.fill" as const, text: String(inputs.partySize), label: `${inputs.partySize} people. Change`, onPress: () => setAsking("people") }]),
        { id: "where", text: whereWords(inputs), label: `Where: ${whereWords(inputs)}. Change`, onPress: () => setAsking("where") },
        { id: "when", text: whenWords(inputs, now), label: `When: ${whenWords(inputs, now)}. Change`, onPress: () => setAsking("when") },
        { id: "money", text: moneyWords(inputs.budget), label: `Budget: ${moneyWords(inputs.budget)}. Change`, onPress: () => setAsking("money") },
        { id: "more", icon: "slider.horizontal.3", label: "More choices", onPress: () => plan("more") },
      ]
    : next
      ? [{ id: "stop", text: `${clock(new Date(next.stop.arrive).toTimeString().slice(0, 5))}, ${next.stop.name}`, label: `Next: ${next.stop.name} at ${next.stop.time}. Open your plan`, onPress: openPlan }]
      : [];

  /* ── the page under the photo, and the clock over it ── */
  const hero = Math.round(Math.max(460, Math.min(height * 0.74, 640)));
  const y = useSharedValue(0);
  const scrolled = useAnimatedScrollHandler({ onScroll: (e) => void (y.value = e.contentOffset.y) });
  const past = hero - insets.top - 8;
  const [overPhoto, setOverPhoto] = useState(true);
  useAnimatedReaction(
    () => y.value < past,
    (over, was) => {
      if (over !== was) runOnJS(setOverPhoto)(over);
    },
    [past]
  );
  // Once the photo has gone, a strip of the page's own colour behind the clock.
  const strip = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (y.value - past + 24) / 24)) }), [past]);

  const change = (to: Mode) => {
    y.value = 0;
    setOverPhoto(true);
    setMode(to);
  };
  const top = (photo: boolean) => <HomeTop mode={mode} onMode={change} groups={groupsOpen} unread={unread} me={me} pro={pro} overPhoto={photo} />;
  const band = christmas ? <CandyCaneBand /> : <KenteBand />;

  if (mode !== "outings") {
    return (
      <LookScreen band="none">
        <Animated.ScrollView key={mode} style={{ flex: 1 }} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop: insets.top, paddingBottom: TAB_BAR.clearance }} showsVerticalScrollIndicator={false}>
          <View style={{ paddingHorizontal: GUTTER, paddingBottom: 12 }}>{top(false)}</View>
          {band}
          <View style={{ paddingHorizontal: GUTTER, paddingTop: 24, gap: 18 }}>
            <Display size={46} weight="700">
              {mode === "trips" ? "Where are you headed?" : "Who's coming?"}
            </Display>
            {mode === "trips" ? <TripsHome /> : <GroupsHome />}
          </View>
        </Animated.ScrollView>
        {christmas ? <DecemberSky focused={focused} /> : null}
      </LookScreen>
    );
  }

  return (
    <LookScreen band="none">
      {/* White over the photo whatever the look; the look's own once it has scrolled away. */}
      {focused && overPhoto ? <StatusBar style="light" /> : null}
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: TAB_BAR.clearance }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrolled}
      >
        {ready ? (
          <HomeHero
            pages={pages}
            at={shown}
            onAt={moveTo}
            more={{ name: "Something else", onPress: () => void startNewPlan(undefined, "home_cta") }}
            height={hero}
            top={insets.top}
            y={y}
            header={top(true)}
            tags={<Tags tags={tags} />}
            actions={
              <>
                {occasion ? (
                  <GoButton text="Plan it" label={`Plan it: ${WORDS[occasion]!.name}, ${whenWords(inputs, now)}, ${moneyWords(inputs.budget)}`} onPress={() => plan("build")} />
                ) : (
                  <GoButton text="Open plan" label="Open your plan" onPress={openPlan} />
                )}
                <AskButton onPress={() => router.push("/chat")} />
              </>
            }
            onPlace={(id) => router.push(`/venue/${id}`)}
          />
        ) : (
          <View style={{ height: hero, backgroundColor: look.colors.background }} />
        )}
        {band}
        {christmas ? <DecemberCard /> : null}
        {draft && inProgress(draft) ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: 22 }}>
            <DraftRow draft={draft} />
          </View>
        ) : null}

        {feed ? <WhatsOn on={feed.on} minute={minute} /> : failed ? <WaysIn /> : ready ? <ShelvesComing /> : null}
        <Tiles />
        {feed ? (
          <>
            <Films films={feed.films} minute={minute} />
            <Featured places={feed.places} minute={minute} />
            <ThingsToDo todo={feed.todo} />
          </>
        ) : null}
        {saved ? <HeardFromCard /> : null}
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top, backgroundColor: look.colors.background }, strip]} />

      <AnswerSheet asking={asking} inputs={inputs} onSet={(patch) => setMine((m) => ({ ...m, ...patch }))} onClose={() => setAsking(null)} />
      <AiConsentSheet
        purpose={askingAi ? "plan" : null}
        onAnswer={(allowed) => {
          setAskingAi(false);
          aiAnswer.current?.(allowed);
          aiAnswer.current = null;
        }}
      />
      {christmas ? <DecemberSky focused={focused} /> : null}
    </LookScreen>
  );
}
