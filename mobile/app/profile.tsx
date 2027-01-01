import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IssueSheet } from "../src/components/IssueSheet";
import { Body, LookButton } from "../src/components/look";
import { Heading, Line, SwitchLine } from "../src/components/profile/Lines";
import { ProCard, type Allowance } from "../src/components/profile/ProCard";
import { ProfileBar, ProfileTop, meShape, type Pill } from "../src/components/profile/ProfileTop";
import { ProSheet } from "../src/components/profile/ProSheet";
import { About, BirthdayField, MONTHS, NameField, isToday, unfold } from "../src/components/profile/You";
import { LookPicker } from "../src/components/redesign/LookPicker";
import { Toast } from "../src/components/Toast";
import { barAt, usePast } from "../src/components/venue/VenueBar";
import { EDGE, topInk } from "../src/components/venue/VenueTop";
import { countSavedPlans, deleteAccount, fetchProfile, profileSeen, updateBirthday, updateDisplayName, uploadAvatar, type Profile as AccountProfile } from "../src/lib/account";
import { getAiConsent, setAiConsent } from "../src/lib/aiConsent";
import { useLook } from "../src/lib/appearance";
import { fetchAllowance } from "../src/lib/chat";
import { clearDraft, loadDraft } from "../src/lib/draft";
import { fitName } from "../src/lib/nameFit";
import { nativeOptional } from "../src/lib/nativeOptional";
import { nudgesOn, setNudges } from "../src/lib/nudges";
import { resetOnboarding } from "../src/lib/onboarding";
import { chooseAction, notice } from "../src/lib/pop";
import { useSeason } from "../src/lib/season";
import { resetLearning } from "../src/lib/signals";
import { SITE_URL } from "../src/lib/site";
import { myStarIds } from "../src/lib/stars";
import { BILLER, CANCEL_WHERE, REVIEW_URL, STORE } from "../src/lib/store";
import { signOut, useAuth } from "../src/lib/useAuth";
import { isVisitor, setVisitor } from "../src/lib/visitor";

/*
 * Resolved defensively: a binary without it gets null and simply cannot change
 * the picture, rather than crashing this whole screen on open.
 */
const ImagePicker = nativeOptional<typeof import("expo-image-picker")>(() => require("expo-image-picker"));

const SUPPORT_EMAIL = "support@duroplans.com";
/** What Apple gives somebody who hides their address. It means nothing to them. */
const HIDDEN_EMAIL = /@privaterelay\.appleid\.com$/i;
const NOT_SAVED = "That didn't save. Check your connection and try again.";

/** What was theirs the last time, so it is there at once when the page opens again. By account. */
let kept: { id: string; plans: number; stars: number } | null = null;
let keptPro: { id: string; allowance: Allowance | null } | null = null;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The letter that stands for them: the first in their name, or in their email when it starts with something else. */
const initialOf = (...from: string[]) => [...from.join("")].find((ch) => ch.toLowerCase() !== ch.toUpperCase())?.toUpperCase() ?? "D";

/**
 * Somebody's own page (owner, 1 Jan 2027: "the profile side where users can
 * change their birth dates and stuff").
 *
 * In the order people use it: who they are, and changing it where it stands;
 * Pro; how the app looks; what it does for them; help; and the way out. Every
 * line here is one that was on it before.
 */
export default function Profile() {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { session, loading, anonymous } = useAuth();
  const season = useSeason();
  const top = insets.top;
  /*
   * An account, as opposed to a session. Somebody who bought Pro without
   * registering has a session and no account, and should be offered Sign in
   * here, not a nameless page with a Log out button that would orphan the
   * subscription they just paid for.
   */
  const hasAccount = Boolean(session) && !anonymous;
  const uid = hasAccount ? session?.user.id : undefined;

  /* ── what is read when the page is opened, or come back to ── */
  const [read, setRead] = useState<AccountProfile | null>(null);
  const me = read ?? profileSeen(uid);
  const [counted, setCounted] = useState<typeof kept>(null);
  const counts = counted ?? (uid && kept?.id === uid ? kept : null);
  // Undefined until it is known: with no account there is none, and somebody who bought Pro without one has theirs.
  const who = session?.user.id;
  const [paid, setPaid] = useState(keptPro);
  const allowance = who ? (paid?.id === who ? paid.allowance : undefined) : loading ? undefined : null;
  const readPaid = useCallback(async () => {
    if (!who) return;
    const a = await fetchAllowance().catch(() => null);
    // A read that did not go through leaves what is known.
    keptPro = { id: who, allowance: a ?? (keptPro?.id === who ? keptPro.allowance : null) };
    setPaid(keptPro);
  }, [who]);
  const [hasDraft, setHasDraft] = useState(false);
  const [aiAllowed, setAiAllowed] = useState(false);
  // Weekend ideas (nudges.ts): null when signed out.
  const [nudges, setNudgesOn] = useState<boolean | null>(null);
  const [visitor, setVisitorOn] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let on = true;
      void loadDraft().then((d) => on && setHasDraft(Boolean(d?.inputs)));
      void getAiConsent().then((v) => on && setAiAllowed(v === "granted"));
      void nudgesOn().then((v) => on && setNudgesOn(v));
      void isVisitor().then((v) => on && setVisitorOn(v));
      if (uid) {
        void fetchProfile().then((p) => on && p && setRead(p));
        void Promise.all([countSavedPlans(), myStarIds()]).then(([plans, stars]) => {
          kept = { id: uid, plans, stars: stars.size };
          if (on) setCounted(kept);
        });
      } else {
        setRead(null);
        setCounted(null);
      }
      void readPaid();
      return () => {
        on = false;
      };
      // Asked again by "Try again" as well.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid, readPaid, attempt])
  );

  const [toast, setToast] = useState<string | null>(null);
  const toastDone = useCallback(() => setToast(null), []);
  const [proOpen, setProOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showBuild, setShowBuild] = useState(false);

  /* ── their name and their birthday, each opening where it is ── */
  const [open, setOpen] = useState<"name" | "birthday" | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  // While the field is open: what is in it, and what was there before.
  const naming = useRef<{ now: string; was: string } | null>(null);

  /** The field has been left, by whichever way. Told twice when the keyboard's own Done closes it. */
  function keepName() {
    const field = naming.current;
    if (!field) return;
    naming.current = null;
    unfold();
    setOpen((o) => (o === "name" ? null : o));
    setTyped(null);
    const next = field.now.trim();
    // Emptied is not a name: what was there stays.
    if (!next || next === field.was) return;
    if (me) setRead({ ...me, displayName: next });
    void updateDisplayName(next).then((ok) => {
      if (!ok) setRead((p) => (p?.displayName === next ? { ...p, displayName: field.was } : p));
      setToast(ok ? "Name saved." : NOT_SAVED);
    });
  }
  // Gone from the page with the field still open: what they typed is kept all the same.
  useEffect(
    () => () => {
      const field = naming.current;
      const next = field?.now.trim();
      if (field && next && next !== field.was) void updateDisplayName(next);
    },
    []
  );

  // One after the other, so the last one chosen is the one that stays.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);
  function keepBirthday(day: number | null, month: number | null, done: boolean) {
    if (!me) return;
    setRead({ ...me, birthDay: day, birthMonth: month });
    clearTimeout(waiting.current);
    const n = ++latest.current;
    const save = () => {
      saving.current = saving.current.then(async () => {
        const ok = await updateBirthday(day, month);
        if (n !== latest.current) return;
        if (!ok) {
          // As it was last saved.
          const was = profileSeen(uid);
          if (was) setRead(was);
          setToast(NOT_SAVED);
        } else if (done) setToast(day ? "Birthday saved." : "Birthday removed.");
      });
    };
    // A month by itself is usually on its way to a day.
    if (done) save();
    else waiting.current = setTimeout(save, 900);
    if (!done) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Long enough to see the day taken.
    setTimeout(() => {
      unfold();
      setOpen((o) => (o === "birthday" ? null : o));
    }, 280);
  }

  function toggle(what: "name" | "birthday") {
    if (open === "name") keepName();
    unfold();
    const next = open === what ? null : what;
    setOpen(next);
    if (next === "name" && me) {
      naming.current = { now: me.displayName, was: me.displayName };
      setTyped(me.displayName);
    }
  }

  /* ── their photo ── */
  const [uploading, setUploading] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  async function pickPhoto() {
    if (!ImagePicker) return setToast("Update the app to change your picture.");
    /*
     * Asked for as they tap and not when the page opens. Asking before there
     * is a reason is how an app gets denied once and then has no way back
     * without a trip to Settings.
     */
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setToast("Photo access is off. Turn it on in Settings to set a picture.");
    const chosen = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      // Compressed on the way out: it fills the width of a phone at most, and a modern camera's 4 MB is bandwidth nobody benefits from.
      quality: 0.7,
    });
    const uri = chosen.canceled ? null : chosen.assets?.[0]?.uri;
    if (!uri) return;
    // There at once, while it goes up.
    setPicked(uri);
    setUploading(true);
    const url = await uploadAvatar(uri);
    setUploading(false);
    if (!url) {
      setPicked(null);
      return setToast("That picture did not upload.");
    }
    setRead((p) => (p ? { ...p, avatarUrl: url } : p));
    setToast("Picture updated.");
  }
  // Another account's page is not this one's photo.
  useEffect(() => setPicked(null), [uid]);

  /* ── the way out ── */
  /**
   * Deleting an account cannot be undone, and has to be possible from inside
   * the app, so it asks twice: once for intent, once for certainty.
   */
  function confirmDelete() {
    chooseAction({
      title: "Delete account?",
      /*
       * Apple's account-deletion guidance, for apps that sell subscriptions:
       * say that billing continues through Apple until it is cancelled.
       * Deleting the row here stops nothing at Apple, and somebody who assumed
       * it did would be charged again next month.
       */
      message: `Your account, saved plans and conversations go for good. This cannot be undone.\n\nIf you have a subscription from ${STORE}, ${BILLER} keeps billing until you cancel it ${CANCEL_WHERE}.`,
      actions: [
        {
          text: "Delete account",
          icon: "trash",
          destructive: true,
          // Certainty is a second question, asked once the first has gone.
          onPress: () =>
            notice("Are you sure?", "There is no way back from this.", [
              { text: "Keep my account", style: "cancel" },
              { text: "Delete for good", style: "destructive", onPress: () => void runDelete() },
            ]),
        },
      ],
    });
  }
  async function runDelete() {
    setDeleting(true);
    try {
      const why = await deleteAccount();
      if (why) {
        notice("Your account is still here", why);
        return;
      }
      await clearDraft();
      await signOut();
      router.replace("/");
    } finally {
      setDeleting(false);
    }
  }

  const askClear = () =>
    chooseAction({
      title: "Clear the plan in progress?",
      message: "Saved plans are not affected.",
      actions: [
        {
          text: "Clear plan",
          icon: "trash",
          destructive: true,
          onPress: async () => {
            await clearDraft();
            setHasDraft(false);
          },
        },
      ],
    });
  /*
   * Plans lean towards what someone keeps and away from what they swap out
   * (taste, on the server). This is the way to make them stop: it deletes what
   * this phone, and the account if signed in, has told Duro.
   */
  const askReset = () =>
    chooseAction({
      title: "Reset what Duro has learned?",
      message: "Your plans lean towards places and dishes like the ones you keep, and away from ones you swap out. This forgets all of it. Saved plans are not affected.",
      actions: [
        {
          text: "Reset",
          icon: "wand.and.stars",
          destructive: true,
          onPress: async () => {
            const ok = await resetLearning();
            notice(ok ? "Done" : "That didn't go through", ok ? "Your next plans start fresh." : "Check your connection and try again.");
          },
        },
      ],
    });

  /* ── the top of the page ── */
  const photo = hasAccount ? (picked ?? me?.avatarUrl ?? null) : null;
  // Theirs as they type it. Nothing until it is known who is here.
  const name = loading ? null : hasAccount ? typed?.trim() || me?.displayName || null : "Keep your plans";
  const email = me?.email || session?.user.email || "";
  const birthday = isToday(me?.birthDay ?? null, me?.birthMonth ?? null);
  const line = !hasAccount ? "You can plan without an account." : birthday ? "Happy birthday" : HIDDEN_EMAIL.test(email) ? "Signed in with Apple" : email;
  const fitted = useMemo(() => (name ? fitName(name, look.id, width - EDGE * 2, Math.round(width * (photo ? 0.153 : 0.173))) : null), [name, look.id, width, photo]);
  const shape = useMemo(() => meShape(fitted, Boolean(photo), hasAccount ? 46 : 54, { width, height, top }), [fitted, photo, hasAccount, width, height, top]);
  const ch = hasAccount ? initialOf(name ?? "", email) : "D";
  const plans = counts?.plans ?? 0;
  const stars = counts?.stars ?? 0;
  const pills = useMemo<Pill[]>(() => {
    // Told when as well, so asking for the same list twice shows it twice.
    const to = (view: "list" | "starred") => router.push({ pathname: "/(tabs)/saved", params: { view, at: String(Date.now()) } });
    const all: Pill[] = [{ key: "photo", icon: "camera.fill", label: photo ? "Change your photo" : "Add photo", bare: Boolean(photo), solid: true, busy: uploading, onPress: () => void pickPhoto() }];
    // None of either is not worth saying.
    if (plans) all.push({ key: "plans", label: plural(plans, "plan"), onPress: () => to("list") });
    if (stars) all.push({ key: "stars", label: `${stars} starred`, onPress: () => to("starred") });
    return all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(photo), uploading, plans, stars]);
  const signIn = useMemo(() => (hasAccount || loading ? null : { icon: "person.crop.circle" as const, label: "Sign in", onPress: () => router.push("/login") }), [hasAccount, loading]);

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => void (y.value = e.contentOffset.y) });
  const past = usePast(y, barAt(shape, top) - 14);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  // The phone's own clock: light on a photo and dark on gold, until the header is behind it.
  const ink = topInk(look.id, Boolean(photo));
  const clock = !past ? (ink === "#12100C" ? "dark" : "light") : look.scheme === "dark" ? "light" : "dark";

  /*
   * "Installed" is the app as it came from the store; anything newer arrived
   * as an update over the air. Updates.createdAt is null on a build running its
   * own code, which is exactly the case worth naming out loud.
   */
  const built = Updates.createdAt
    ? `Updated ${Updates.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${Updates.createdAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
    : "Running the installed build";
  const visit = (path: string) => void Linking.openURL(`${SITE_URL}${path}`);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {focused ? <StatusBar style={clock} animated /> : null}
      <ProfileBar past={past} shape={shape} top={top} y={y} ink={ink} photo={photo} title={hasAccount ? (name ?? "You") : "Settings"} ch={hasAccount ? ch : null} />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        indicatorStyle={look.scheme === "dark" ? "white" : "black"}
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
      >
        <ProfileTop look={look} shape={shape} width={width} name={name} fitted={fitted} line={line} ch={ch} photo={photo} pills={pills} main={signIn} onName={hasAccount && me && !me.partial && open !== "name" ? () => toggle("name") : undefined} y={y} />

        {/* Only for somebody signed in: what is here is kept with an account. */}
        {!hasAccount ? null : !me ? (
          <View style={{ height: 124 }} />
        ) : me.partial ? (
          <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE, paddingTop: 22, paddingBottom: 8 }}>
            Your details didn't load.{" "}
            <Body size={16} weight="700" color={c.accent} onPress={() => setAttempt((n) => n + 1)}>
              Try again
            </Body>
          </Body>
        ) : (
          <View style={{ paddingTop: 8 }}>
            <About title="Name" value={me.displayName} missing="Add it" open={open === "name"} onPress={() => toggle("name")} line={false}>
              <NameField
                value={typed ?? ""}
                onType={(now) => {
                  setTyped(now);
                  if (naming.current) naming.current.now = now;
                }}
                onDone={keepName}
              />
            </About>
            <About title="Birthday" value={me.birthDay && me.birthMonth ? `${me.birthDay} ${MONTHS[me.birthMonth - 1]}` : null} missing="Add it" open={open === "birthday"} onPress={() => toggle("birthday")}>
              <BirthdayField day={me.birthDay} month={me.birthMonth} onChange={keepBirthday} onRemove={() => keepBirthday(null, null, true)} />
            </About>
          </View>
        )}

        {/*
          Shown signed out too, because the answer to "what does this cost"
          should not need an account first, and buying it does not either.
        */}
        <ProCard allowance={allowance} onPress={() => setProOpen(true)} style={hasAccount ? undefined : { marginTop: 24 }} />

        {/* Chosen from pictures of it: every screen works the same in each. */}
        <Heading>Look</Heading>
        <View style={{ paddingHorizontal: EDGE - 5, paddingTop: 3 }}>
          <LookPicker />
        </View>

        <Heading>Settings</Heading>
        {/*
          Promotional, so it goes only to people who said yes here or when
          asked (nudges.ts). Shown with an account, since it is sent to one.
        */}
        {hasAccount && nudges !== null ? (
          <SwitchLine
            icon="bell"
            title="Weekend ideas"
            sub="Ideas and news, twice a week at most"
            value={nudges}
            onChange={(on) => {
              setNudgesOn(on);
              void setNudges(on).then((r) => {
                if (r.ok) return on ? undefined : setToast("Off. Reminders for your plans still come.");
                setNudgesOn(!on);
                if (r.message) setToast(r.message);
              });
            }}
          />
        ) : null}
        {/* Visitor prices (0106): castles and museums charge visitors from abroad more. */}
        <SwitchLine
          icon="globe"
          title="I'm visiting Ghana"
          sub="Sights at their visitor price"
          value={visitor}
          onChange={(on) => {
            setVisitorOn(on);
            void setVisitor(on);
          }}
        />
        {/* The other half of asking: being able to take it back. Off means plans get a plain description, and Durobot asks again before anything is sent. */}
        <SwitchLine
          icon="sparkles"
          title="Use AI (Anthropic's Claude)"
          sub="What you type is sent to Anthropic"
          value={aiAllowed}
          onChange={(on) => {
            setAiAllowed(on);
            void setAiConsent(on ? "granted" : "declined");
          }}
        />
        {season.inDates || season.preview ? <SwitchLine icon="gift.fill" title="Christmas decorations" sub="All December" value={!season.off} onChange={(on) => season.setOff(!on)} /> : null}

        <Heading>Help</Heading>
        {/* Above the mail, and apart from it: this lands in a queue with the screen, the build and the error attached. */}
        <Line icon="exclamationmark.bubble" title="Report a problem" onPress={() => setIssueOpen(true)} />
        <Line icon="envelope" title="Contact us" onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Duro")}`)} />
        <Line icon="star" title="Rate Duro" onPress={() => void Linking.openURL(REVIEW_URL)} />
        <Line
          icon="play.fill"
          title="Replay the intro"
          onPress={async () => {
            await resetOnboarding();
            router.replace("/onboarding");
          }}
        />
        <Line icon="wand.and.stars" title="Reset what Duro has learned" onPress={askReset} />
        {hasDraft ? <Line icon="trash" title="Clear the plan in progress" onPress={askClear} /> : null}

        <View style={{ paddingHorizontal: EDGE, paddingTop: 34, alignItems: "stretch" }}>
          {hasAccount ? (
            <>
              <LookButton label="Log out" kind="outline" onPress={() => void signOut()} />
              <Pressable accessibilityRole="button" disabled={deleting} onPress={confirmDelete} style={({ pressed }) => ({ height: 50, alignItems: "center", justifyContent: "center", marginTop: 6, opacity: pressed ? 0.6 : 1 })}>
                {deleting ? (
                  <ActivityIndicator size="small" color={c.danger} />
                ) : (
                  <Body size={16} weight="600" color={c.danger}>
                    Delete account
                  </Body>
                )}
              </Pressable>
            </>
          ) : null}
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 26, marginTop: hasAccount ? 14 : 0 }}>
            <Body size={15} weight="600" tone="secondary" onPress={() => visit("/privacy")}>
              Privacy
            </Body>
            <Body size={15} weight="600" tone="secondary" onPress={() => visit("/terms")}>
              Terms of use
            </Body>
          </View>
          {/*
            Which version is running, and not which was published last. One
            downloads behind what somebody is doing and is there the next time
            they open the app, so a date they can hold against a message they
            were sent settles most of "I still can't see it". The id is behind a
            tap: it is of use once something is already wrong.
          */}
          <Pressable
            onPress={() => setShowBuild((v) => !v)}
            // Hidden: hold to see Christmas outside its dates.
            onLongPress={() => {
              const on = !season.preview;
              season.setPreview(on);
              setToast(on ? "Christmas preview on 🎄" : "Christmas preview off");
            }}
            delayLongPress={800}
            style={{ marginTop: 16, paddingVertical: 6 }}
          >
            <Body size={13} tone="tertiary" center style={{ lineHeight: 18 }}>
              {`Duro! ${Constants.expoConfig?.version ?? ""} · Accra\n${built}${showBuild ? `\n${Updates.updateId ?? "no update id"}` : ""}`}
            </Body>
          </Pressable>
        </View>
      </Animated.ScrollView>

      <ProSheet
        visible={proOpen}
        onClose={() => setProOpen(false)}
        accountless={!hasAccount}
        tier={allowance?.tier ?? "free"}
        /*
         * Read again and not assumed. The purchase tells RevenueCat, which
         * tells our webhook, which writes the row the server gates on. Turning
         * the label here would be a subscription the app believes in and the
         * server does not.
         */
        onPurchased={() => {
          void readPaid();
          setToast("Welcome to Duro Pro.");
        }}
      />
      <IssueSheet visible={issueOpen} onClose={() => setIssueOpen(false)} onDone={setToast} context={{ screen: "profile" }} />
      <Toast message={toast} onDone={toastDone} lift={16} />
    </View>
  );
}
