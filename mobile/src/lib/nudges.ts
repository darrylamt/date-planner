import { Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
import { notice } from "./pop";
import { pushPermission, registerForPush } from "./push";

/*
 * Weekend ideas, new this week and "it's been a while" (the server's
 * nudges.ts, 0100). Promotional, so off until the person turns them on, here
 * or in Profile, and off again whenever they like (App Store 4.5.4). Plan
 * reminders and birthday greetings are not part of it.
 */

/*
 * v2: asked after a plan is saved, the moment the app has just been useful
 * (owner, 9 Nov 2026), rather than on Home before it had done anything. A
 * phone that said "Not now" on Home is asked once more, this way.
 */
const ASKED = "duro.nudges.asked.v2";

/** Whether they are on for this account; null when signed out or not yet available (before 0100). */
export async function nudgesOn(): Promise<boolean | null> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user || user.is_anonymous) return null;
    const { data, error } = await supabase.from("notification_prefs").select("nudges").eq("user_id", user.id).maybeSingle();
    if (error) return null;
    return Boolean(data?.nudges);
  } catch {
    return null;
  }
}

/**
 * Turn them on or off. On asks the phone for notifications first, since a
 * nudge needs somewhere to go; a refusal there leaves them off and says so.
 */
export async function setNudges(on: boolean): Promise<{ ok: boolean; message?: string }> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user || user.is_anonymous) return { ok: false, message: "Sign in to get these." };
    if (on) {
      const push = await registerForPush();
      if (push === "denied") return { ok: false, message: "Notifications are off for Duro. Turn them on in Settings, then try again." };
      if (push !== "granted") return { ok: false, message: "That did not work on this phone. Try again later." };
    }
    const { error } = await supabase
      .from("notification_prefs")
      .upsert({ user_id: user.id, nudges: on, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return error ? { ok: false, message: "That did not save. Try again when you have signal." } : { ok: true };
  } catch {
    return { ok: false, message: "That did not save. Try again when you have signal." };
  }
}

/**
 * Asked once on this phone, signed in and not already on: the consent the
 * guideline asks for, in our own words, with the way to undo it named.
 */
export async function askForNudgesOnce(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(ASKED)) return;
    const current = await nudgesOn();
    if (current === null) return; // signed out, or the server is not ready for it
    await AsyncStorage.setItem(ASKED, "1");
    if (current) return;
    notice(
      "Plans for Friday, every Thursday?",
      "On Thursday evenings, what's on in Accra that weekend, ready to plan in a tap. Now and then what's new on Duro, or a nudge if it's been a while. At most twice a week. You can turn this off in Profile.",
      [
        { text: "Not now", style: "cancel" },
        {
          text: "Turn on",
          onPress: () =>
            void setNudges(true).then((r) => {
              if (!r.ok && r.message) notice("Not turned on", r.message);
            }),
        },
      ]
    );
  } catch {
    // Asked another time.
  }
}

/*
 * Asked once on the next open (owner, 19 Nov 2026): notifications came after
 * many people installed, and a bug (fixed by 0115) stopped some who said yes
 * from ever getting them. So anyone signed in who is not fully set up (the
 * phone allows Duro, the token is saved, the notes are on) is asked once.
 * A phone that already refused iOS's own prompt cannot be shown it again, so
 * the yes there opens Duro in Settings instead.
 */
const ASKED_ON_OPEN = "duro.notifs.asked-on-open.v3";

export async function askNotificationsOnOpen(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(ASKED_ON_OPEN)) return;
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user || user.is_anonymous) return;
    const perm = await pushPermission();
    if (!perm) return; // a build without notifications
    const [on, { count }] = await Promise.all([
      nudgesOn(),
      supabase.from("push_tokens").select("token", { count: "exact", head: true }).eq("user_id", user.id),
    ]);
    if (on === null) return; // the server is not ready for it
    await AsyncStorage.setItem(ASKED_ON_OPEN, "1");
    if (perm.granted && on && (count ?? 0) > 0) return; // already set up
    const blocked = !perm.granted && !perm.canAskAgain;
    notice(
      "Turn on notifications?",
      "A reminder before each plan, what's on in Accra every Thursday, and news from places you star. At most twice a week, and you can turn it off in Profile." +
        (blocked ? "\n\nNotifications are off for Duro on this phone, so this opens Settings: turn on Allow Notifications, then come back." : ""),
      [
        { text: "Not now", style: "cancel" },
        {
          text: blocked ? "Open Settings" : "Turn on",
          onPress: () => {
            if (blocked) {
              void Linking.openSettings();
              return;
            }
            void setNudges(true).then((r) => {
              if (!r.ok && r.message) notice("Not turned on", r.message);
            });
          },
        },
      ]
    );
  } catch {
    // Asked another time.
  }
}
