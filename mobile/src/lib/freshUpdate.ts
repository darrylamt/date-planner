import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import * as Updates from "expo-updates";

/*
 * Run the newest update now, not on the launch after next (owner, 13 Dec
 * 2026: "they require the app to be closed and opened again... can we force
 * that"). By default expo-updates downloads a new update while the app runs
 * the old one, and only uses it the next time the app is opened from cold.
 *
 * At launch, while the splash is still up, this asks for a newer update and,
 * if there is one, downloads it and restarts into it before anything is on
 * screen. It waits at most LAUNCH_WAIT_MS: on a slow line or none, the app
 * opens as it is and the download carries on for next time.
 *
 * Coming back to the app after AWAY_MS or more does the same, since the
 * screen was likely going to be looked at fresh anyway. A shorter trip away
 * (answering a message mid-plan) never restarts anything.
 *
 * One restart per update: if the app is still not running an update it
 * already restarted for (expo-updates rolled it back after a crash), it is
 * not tried again, so a bad update can never cause a restart loop.
 */
const LAUNCH_WAIT_MS = 3000;
const AWAY_MS = 30 * 60 * 1000;
const TRIED_KEY = "duro.update.reloadedFor";

const enabled = () => Updates.isEnabled && !__DEV__;

async function fetchNewer(): Promise<string | null> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return null;
  const got = await Updates.fetchUpdateAsync();
  if (!got.isNew || !got.manifest) return null;
  const id = (got.manifest as { id?: string }).id ?? null;
  if (!id || id === Updates.updateId) return null;
  if ((await AsyncStorage.getItem(TRIED_KEY)) === id) return null;
  return id;
}

async function restartInto(id: string): Promise<void> {
  await AsyncStorage.setItem(TRIED_KEY, id);
  await Updates.reloadAsync();
}

/**
 * Started at launch, before the splash is hidden. Resolves when the app may
 * show itself: at once with nothing newer, or after LAUNCH_WAIT_MS at most.
 * When a newer update is ready in time the app restarts instead.
 */
export function updateOnLaunch(): Promise<void> {
  if (!enabled()) return Promise.resolve();
  let late = false;
  const attempt = fetchNewer()
    .then(async (id) => {
      if (!id || late) return;
      await restartInto(id);
      // This runs on for a moment after the restart is asked for, and saying "nothing newer" in it would set the name
      // playing (Opening.tsx) only to be cut off. Should the restart not come, the wait below opens the app.
      await new Promise<void>(() => undefined);
    })
    .catch(() => undefined);
  const timeout = new Promise<void>((resolve) =>
    setTimeout(() => {
      late = true;
      resolve();
    }, LAUNCH_WAIT_MS)
  );
  return Promise.race([attempt, timeout]);
}

/** Checks again when the app comes back after a long time away. Returns the unsubscribe. */
export function updateOnReturn(): () => void {
  if (!enabled()) return () => undefined;
  let leftAt: number | null = null;
  const sub = AppState.addEventListener("change", (state) => {
    if (state === "background") leftAt = Date.now();
    if (state !== "active" || leftAt == null) return;
    const away = Date.now() - leftAt;
    leftAt = null;
    if (away < AWAY_MS) return;
    void fetchNewer()
      .then((id) => (id && AppState.currentState === "active" ? restartInto(id) : undefined))
      .catch(() => undefined);
  });
  return () => sub.remove();
}
