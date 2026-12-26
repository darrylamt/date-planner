import { Platform } from "react-native";
import Constants from "expo-constants";
import { nativeOptional } from "./nativeOptional";
import { supabase } from "./supabase";

/**
 * Registering this device to be told about its own plans.
 *
 * ── why this is not called on launch ────────────────────────────────────
 * iOS lets you ask for notification permission exactly once. Ask on first
 * open, before anybody has a plan to be reminded about, and most people say no
 * to a question they have no reason to answer yet, and the decision is final
 * until they go and find it in Settings.
 *
 * So the ask is deferred to the moment it explains itself: somebody has just
 * saved a plan for a date in the future, and a reminder the night before is
 * obviously for them. That is the only place this is called from.
 *
 * ── and why the module is optional ──────────────────────────────────────
 * expo-notifications is native, and native code does not ship over the air. A
 * build already on somebody's phone will receive this JavaScript and not the
 * module it needs, so importing it directly would throw on the first render of
 * whichever screen touched it. nativeOptional turns that into null, the
 * feature quietly does not exist on older builds, and the rest of the app is
 * untouched.
 */
const Notifications = nativeOptional<typeof import("expo-notifications")>(() =>
  require("expo-notifications")
);
const Device = nativeOptional<typeof import("expo-device")>(() => require("expo-device"));

/** Whether this build can do notifications at all. */
export function pushAvailable(): boolean {
  return Notifications !== null;
}

/**
 * Ask, then store the token.
 *
 * Returns what happened rather than a boolean, because the three outcomes need
 * different handling by the caller: granted is worth a word, denied must never
 * be asked about again, and unavailable is an older build rather than a
 * refusal and should say nothing at all.
 */
export type PushOutcome = "granted" | "denied" | "unavailable" | "failed";

export async function registerForPush(): Promise<PushOutcome> {
  if (!Notifications) return "unavailable";

  // A simulator has no push certificate and will throw rather than return a
  // token, which is a confusing crash to hit while testing something else.
  if (Device && !Device.isDevice) return "unavailable";

  try {
    /*
     * Android 13 shows no permission dialog until the app has a channel to
     * post in, and before 8 there are no channels at all. One channel: Duro
     * sends few enough that people need no way to mute some and keep others.
     */
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Duro",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;

    /*
     * Only ask when iOS would actually show the dialog. Calling request on a
     * denied permission silently resolves denied without prompting, so asking
     * again is not a second chance, it is a wasted round trip.
     */
    if (status !== "granted" && existing.canAskAgain) {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return "denied";

    /*
     * The project id has to be passed explicitly in a bare workflow build.
     * Without it getExpoPushTokenAsync throws at runtime with a message about
     * a missing experience id, which is a thing to discover in TestFlight
     * rather than here.
     */
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const { data: token } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    if (!token) return "failed";

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return "failed";

    /*
     * Upsert on the token, because Expo rotates them: the same device can come
     * back with a different one after an update, and the same token can come
     * back on every launch. Keyed on the token, a repeat is a no-op instead of
     * a duplicate that sends somebody two of everything.
     */
    /*
     * Claimed for whoever is signed in now (0115). The plain upsert failed for
     * anyone who had used another account on this phone: the row was that
     * account's, RLS refused the update, and notifications could never be
     * turned on (16 Nov 2026). The upsert stays as the fallback until 0115 runs.
     */
    const platform = Platform.OS === "ios" ? "ios" : "android";
    const claimed = await supabase.rpc("claim_push_token", { p_token: token, p_platform: platform });
    if (!claimed.error) return "granted";
    const { error } = await supabase
      .from("push_tokens")
      .upsert({ token, user_id: user.id, platform, updated_at: new Date().toISOString() }, { onConflict: "token" });

    return error ? "failed" : "granted";
  } catch {
    // A device that will not give a token is not a reason to interrupt
    // somebody who has just saved a plan.
    return "failed";
  }
}

/** The group chat in front of somebody just now. Its messages are already on the screen. */
let groupOnScreen: string | null = null;

/**
 * Say which group is being read, or null on the way out. Its messages stop
 * banging on the glass while it is open, and the ones waiting on the lock
 * screen are cleared, because they have been read.
 */
export function readingGroup(id: string | null): void {
  groupOnScreen = id;
  if (!id || !Notifications) return;
  void (async () => {
    try {
      const waiting = await Notifications.getPresentedNotificationsAsync();
      await Promise.all(waiting.filter((n) => n.request.content.data?.room === id).map((n) => Notifications.dismissNotificationAsync(n.request.identifier)));
    } catch {
      // They stay until they are swiped away.
    }
  })();
}

/**
 * How a notification behaves while the app is open.
 *
 * Set once, at the root. Without it a reminder that arrives while somebody is
 * looking at the app does nothing at all, which reads as a notification that
 * failed rather than one that was politely suppressed.
 *
 * A message in a group makes a sound, as a chat does, unless that group is
 * the screen they are on.
 */
export function configureNotificationHandler(): void {
  if (!Notifications) return;
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const group = n.request.content.data?.room;
      const reading = Boolean(group) && group === groupOnScreen;
      return {
        shouldShowBanner: !reading,
        shouldShowList: !reading,
        shouldPlaySound: Boolean(group) && !reading,
        shouldSetBadge: false,
      };
    },
  });
}

/**
 * Take somebody to the plan a reminder was about.
 *
 * Two cases, and both matter. A tap while the app is running arrives on the
 * response listener; a tap that launched the app from cold has already
 * happened by the time this runs, and only getLastNotificationResponseAsync
 * knows about it. Handling just the first is how a notification works
 * perfectly in testing and does nothing for a phone that was asleep.
 *
 * Returns its own unsubscribe, so the caller's effect can clean up.
 */
export function subscribeToNotificationTaps(open: (url: string) => void): () => void {
  if (!Notifications) return () => {};

  const urlFrom = (response: unknown): string | null => {
    const data = (response as { notification?: { request?: { content?: { data?: unknown } } } })
      ?.notification?.request?.content?.data as { url?: unknown } | undefined;
    /*
     * Only ever a path on this app. The payload is ours, but it arrives from
     * the network, and a push that could hand an arbitrary string to the
     * router is a push that could send somebody anywhere.
     */
    return typeof data?.url === "string" && data.url.startsWith("/") ? data.url : null;
  };

  // Cold start: the tap that opened the app happened before this listener.
  void Notifications.getLastNotificationResponseAsync().then((response) => {
    const url = response ? urlFrom(response) : null;
    if (url) open(url);
  });

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = urlFrom(response);
    // Already looking at that group: opening it again would only stack a second one on top.
    if (url && url !== `/group/${groupOnScreen}`) open(url);
  });

  return () => sub.remove();
}

/** Whether this phone already lets Duro notify, and whether iOS would still show its prompt. */
export async function pushPermission(): Promise<{ granted: boolean; canAskAgain: boolean } | null> {
  if (!Notifications) return null;
  try {
    const p = await Notifications.getPermissionsAsync();
    return { granted: p.status === "granted", canAskAgain: p.canAskAgain };
  } catch {
    return null;
  }
}
