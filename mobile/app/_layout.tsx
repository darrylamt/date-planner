import { useCallback, useEffect, useState } from "react";
import { Stack, router, usePathname, type ErrorBoundaryProps } from "expo-router";
import { AppState, Pressable, Text, View } from "react-native";
import { installCrashReporter, reportCrash } from "../src/lib/crashReport";
import { clearDraft } from "../src/lib/draft";
import { startNewPlan } from "../src/lib/startPlan";
import { OCCASION_IDS } from "../src/lib/planConstants";
import type { Occasion, PlanEntry } from "../src/lib/types";
import { refreshWidgets } from "../src/lib/widgets";
import { updateOnLaunch, updateOnReturn } from "../src/lib/freshUpdate";
import { recordOpen } from "../src/lib/usage";
import { refreshLiveActivity, unfollow } from "../src/lib/liveActivity";
import { supabase } from "../src/lib/supabase";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
// Imported per weight rather than from the package root: the root re-exports
// every weight and italic, and Metro bundles the assets it can see, 14 files
// where 5 are used.
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import { Figtree_700Bold } from "@expo-google-fonts/figtree/700Bold";
import { Figtree_800ExtraBold } from "@expo-google-fonts/figtree/800ExtraBold";
// Display type for each look (looks.ts): Kente, Night and Daylight.
import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque/800ExtraBold";
import { InterTight_600SemiBold } from "@expo-google-fonts/inter-tight/600SemiBold";
import { InterTight_700Bold } from "@expo-google-fonts/inter-tight/700Bold";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";
import { Geist_800ExtraBold } from "@expo-google-fonts/geist/800ExtraBold";
import { useIsDark, useTheme } from "../src/lib/useTheme";
import { AppearanceProvider } from "../src/lib/appearance";
import { askNotificationsOnOpen } from "../src/lib/nudges";
import { BurstProvider } from "../src/components/Burst";
import { Opening } from "../src/components/Opening";
import { PopRoot } from "../src/components/Pop";
import { SeasonProvider } from "../src/lib/season";
import { SeasonSnow } from "../src/components/season/Christmas";
import {
  configureNotificationHandler,
  subscribeToNotificationTaps,
} from "../src/lib/push";

// Hold the splash until the face is ready, so the first frame is not set in a
// fallback font and then reflowed. Opening.tsx takes it from there.
void SplashScreen.preventAutoHideAsync();

// A newer update, if there is one, is fetched and started behind the splash
// (freshUpdate.ts): people run the latest without closing and reopening.
const launchReady = updateOnLaunch();

// Every uncaught error goes to the admin's Issues, with its message (crashReport.ts).
installCrashReporter();

/**
 * A screen that fails to draw, caught rather than taking the app down
 * (30 Oct 2026). Plain views and fixed colours, because it may be standing in
 * for the providers that the themed ones need. "Start over" clears the plan in
 * progress, which reopens on every launch and could fail the same way again.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
    void reportCrash(error, "screen");
  }, [error]);
  const button = (label: string, onPress: () => void, filled: boolean) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        backgroundColor: filled ? "#0F766E" : "transparent",
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: "center",
        alignSelf: "stretch",
      }}
    >
      <Text style={{ color: filled ? "#FFFFFF" : "#0F766E", fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: "#F6F9F8", justifyContent: "center", padding: 24, gap: 12 }}>
      <Text style={{ fontSize: 24, fontWeight: "700", color: "#0C1413" }}>Something went wrong</Text>
      <Text style={{ fontSize: 16, color: "#5F6E6C" }}>
        We have been sent the details. Try again, or start the plan over.
      </Text>
      <View style={{ height: 12 }} />
      {button("Try again", () => void retry(), true)}
      {button(
        "Start over",
        () =>
          void clearDraft()
            .catch(() => undefined)
            .then(() => retry())
            .then(() => router.replace("/")),
        false
      )}
    </View>
  );
}

/**
 * Everything theme-aware lives below AppearanceProvider.
 *
 * useTheme now reads the stored light/dark preference, so calling it in the
 * same component that mounts the provider would read the default and never
 * see the user's choice. Splitting the shell out is what makes the toggle
 * actually repaint the app.
 */
export default function RootLayout() {
  return (
    <AppearanceProvider>
      {/* Christmas and any season after it: decorations over the look (season.tsx). */}
      <SeasonProvider>
        <RootShell />
      </SeasonProvider>
    </AppearanceProvider>
  );
}

/** The screen in front of somebody, for a tapped notification that would open it again. */
let here = "";
function Here() {
  const path = usePathname();
  useEffect(() => {
    here = path;
  }, [path]);
  return null;
}

function RootShell() {
  const c = useTheme();
  const isDark = useIsDark();

  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    InterTight_600SemiBold,
    InterTight_700Bold,
    Geist_600SemiBold,
    Geist_700Bold,
    Geist_800ExtraBold,
  });

  // The update check at launch is over (3 seconds at most), with nothing newer to start instead.
  const [checked, setChecked] = useState(false);
  useEffect(() => void launchReady.then(() => setChecked(true)), []);
  // The name has played to its end (owner, 2 Jan 2027), and the app is in front of them.
  const [open, setOpen] = useState(false);
  const opened = useCallback(() => setOpen(true), []);

  // Back after half an hour or more: the newest update, if there is one.
  useEffect(() => updateOnReturn(), []);

  /*
   * How a reminder behaves, and where tapping one goes.
   *
   * Set at the root because both are global: without a handler a notification
   * arriving while the app is open does nothing at all, which reads as one
   * that failed rather than one politely suppressed, and a tap has to be able
   * to open a plan from any screen.
   *
   * Nothing here asks for permission. That happens once, on saving a plan for
   * a future date, where the question explains itself. See src/lib/push.ts.
   */
  useEffect(() => {
    configureNotificationHandler();
    return subscribeToNotificationTaps((url) => {
      /*
       * A notification that starts a new plan (a nudge, a birthday) goes
       * through startNewPlan, which asks before replacing a plan in progress;
       * opening /plan/new?fresh=1 directly wiped it without a word.
       */
      const [path, query = ""] = url.split("?");
      if (path === "/plan/new" && /(^|&)fresh=1(&|$)/.test(query)) {
        const q = Object.fromEntries(
          query.split("&").map((kv) => {
            const [k, v = ""] = kv.split("=");
            return [k, decodeURIComponent(v)];
          })
        );
        const entry = /^[a-z_]{1,32}$/.test(q.from ?? "") ? (q.from as PlanEntry) : undefined;
        const occasion = (OCCASION_IDS as readonly string[]).includes(q.occasion ?? "") ? (q.occasion as Occasion) : undefined;
        void startNewPlan(occasion, entry, {
          ...(q.date ? { date: q.date } : {}),
          ...(q.start ? { start: q.start } : {}),
        });
        return;
      }
      /*
       * Where they are already, as when a phone locks on a group's chat and the
       * next message is tapped: a second copy on top would only be in the way
       * of Back. From somewhere inside it, its details say, back to it.
       */
      if (!query && path === here) return;
      if (!query && here.startsWith(`${path}/`)) return router.dismissTo(url as never);
      router.push(url as never);
    });
  }, []);

  /*
   * The home screen widget, kept current: when the app opens and whenever it
   * comes back to the front, which is when a plan made on another phone or
   * the passing of a day would otherwise leave it saying the wrong thing.
   */
  useEffect(() => {
    void refreshWidgets();
    // The day's first open, for how many come back (usage.ts records later ones on return to the front).
    void recordOpen();
    // Tonight's Live Activity moves along only when the app runs, so every opening moves it.
    void refreshLiveActivity();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        void refreshWidgets();
        void refreshLiveActivity();
      }
    });
    // Signing out must take the last person's plan off the home screen, and off the Lock Screen.
    const { data: auth } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void refreshWidgets();
      if (event === "SIGNED_OUT") void unfollow();
    });
    return () => {
      sub.remove();
      auth.subscription.unsubscribe();
    };
  }, []);

  // Once per phone: anyone signed in without notifications set up is asked (nudges.ts), when they have seen the app.
  useEffect(() => {
    if (!open) return;
    const askLater = setTimeout(() => void askNotificationsOnOpen(), 2500);
    return () => clearTimeout(askLater);
  }, [open]);

  // On an error too: a missing font falls back to the phone's own, and never leaves somebody at a splash screen.
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* Emoji bursts thrown from buttons, over every screen. See Burst. */}
        <BurstProvider>
        {/* Menus, questions and news, over every screen in the app's own look. See lib/pop.ts. */}
        <PopRoot>
        <StatusBar style={isDark ? "light" : "dark"} />
        <Here />
        <Stack
          screenOptions={{
            headerTintColor: c.accent,
            headerTitleStyle: { color: c.text },
            headerStyle: { backgroundColor: c.background },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: c.background },
          }}
        >
          {/* The title is never shown, it is what the next screen's back
              button borrows, which otherwise reads "(tabs)". */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Home" }} />
          <Stack.Screen name="plan/new" options={{ title: "" }} />
          {/* Pick a mood, shake, go: the night with no plan, or past the end of one.
              Swiping back is from the edge only here and in Who pays: iOS 26 takes a
              drag to the right anywhere for "back", and a flick of the wheel is one. */}
          <Stack.Screen name="where-next" options={{ title: "", fullScreenGestureEnabled: false }} />
          {/* The night's money: a wheel for who pays, and the split afterwards. */}
          <Stack.Screen name="who-pays" options={{ title: "", fullScreenGestureEnabled: false }} />
          <Stack.Screen name="split" options={{ title: "" }} />
          {/* A focused task rather than a destination, so it is pushed like
              the planner instead of sitting in the tab bar. */}
          {/*
            Named, because "Ask" described the verb rather than the thing. A
            product people call by name is one they come back to on purpose.
            The face sits on the right, where an avatar goes.
          */}
          <Stack.Screen
            name="chat"
            options={{
              title: "Durobot",
              // No robot: Durobot's face is its orb, in the screen's own header (chat.tsx).
              headerRight: () => null,
            }}
          />
          {/* No bar: the screen draws its own close button over its own stage. */}
          <Stack.Screen name="login" options={{ presentation: "modal", title: "Sign in", headerShown: false }} />
          {/*
            Out of the tab bar and behind the avatar on Home. Settings is
            somewhere people go a few times ever, and its slot now holds
            Venues, which they use every week.
          */}
          <Stack.Screen name="profile" options={{ title: "Settings", headerShown: false }} />
          {/* Its photo goes to the top of the screen, and it draws a header of its own once that has gone by. */}
          <Stack.Screen name="venue/[id]" options={{ title: "", headerShown: false }} />
          {/* Their own headers too. Their days are dragged sideways, which iOS 26 takes for going back wherever it starts: here, only from the edge. */}
          <Stack.Screen name="event/[id]" options={{ title: "", headerShown: false, fullScreenGestureEnabled: false }} />
          <Stack.Screen name="film/[slug]" options={{ title: "", headerShown: false, fullScreenGestureEnabled: false }} />
          <Stack.Screen name="events" options={{ title: "What's on" }} />
          {/* A long list Durobot gave, whole: it writes the days it covers as its title. */}
          <Stack.Screen name="listed" options={{ title: "" }} />
          {/* Group chats (Dec 2026): the chat draws its own title, and /g/<code> is where an invite link lands. */}
          <Stack.Screen name="group/new" options={{ title: "" }} />
          <Stack.Screen name="group/[id]/index" options={{ title: "" }} />
          <Stack.Screen name="group/[id]/about" options={{ title: "" }} />
          {/* A plan goes to the top of the screen and has its own way out. It is swiped from stop to stop, so back is from the edge only. */}
          <Stack.Screen name="group/[id]/plan" options={{ title: "", headerShown: false, fullScreenGestureEnabled: false }} />
          <Stack.Screen name="plan/[slug]" options={{ title: "", headerShown: false, fullScreenGestureEnabled: false }} />
          <Stack.Screen name="g/[code]" options={{ title: "" }} />
          {/* Full screen and gesture-locked: a half-swiped intro that lands
              back on an empty app is worse than no intro. */}
          <Stack.Screen
            name="onboarding"
            options={{ headerShown: false, gestureEnabled: false, animation: "fade" }}
          />
        </Stack>
        {/* At Christmas, a light snow over every screen (owner, 9 Dec). */}
        <SeasonSnow />
        </PopRoot>
        </BurstProvider>
        {/* Over all of it, until it has played. */}
        {open ? null : <Opening ready={checked} onOpen={opened} />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
