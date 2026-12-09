import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * The time of year the app is dressed for, if any (owner, 9 Dec 2026:
 * "lets build the christmas theme, ginger breads, candy canes, etc. some
 * easter eggs").
 *
 * Christmas runs from 1 December to 2 January on the phone's own calendar
 * and switches itself on and off with no update. It decorates and never
 * recolours: in the redesign the look is the identity, so Kente stays Kente
 * with a candy cane on it.
 *
 * Two switches, kept on the phone:
 * - "Christmas decorations" in Settings turns it off for someone who would
 *   rather not (and back on).
 * - Holding the version line in Settings previews it outside its dates.
 */
export type Season = "christmas" | null;

/** The days inside the season that get their own words. */
export type SeasonDay = "eve" | "christmas" | "boxing" | "nye" | "newyear" | null;

const PREVIEW_KEY = "duro.season.preview";
const OFF_KEY = "duro.season.off";

/** Inclusive: all of December, New Year's Day, and the 2nd for the stragglers. */
export function isChristmas(at: Date = new Date()): boolean {
  const m = at.getMonth() + 1;
  return m === 12 || (m === 1 && at.getDate() <= 2);
}

export function seasonDay(at: Date = new Date()): SeasonDay {
  const m = at.getMonth() + 1;
  const d = at.getDate();
  if (m === 12 && d === 24) return "eve";
  if (m === 12 && d === 25) return "christmas";
  if (m === 12 && d === 26) return "boxing";
  if (m === 12 && d === 31) return "nye";
  if (m === 1 && d === 1) return "newyear";
  return null;
}

/** Whole days until Christmas Day, or null once it has passed this season. */
export function daysToChristmas(at: Date = new Date()): number | null {
  if (at.getMonth() !== 11 || at.getDate() > 25) return null;
  return 25 - at.getDate();
}

const SeasonContext = createContext<{
  season: Season;
  /** Today's own day in the season, when it has one. */
  day: SeasonDay;
  inDates: boolean;
  preview: boolean;
  setPreview: (on: boolean) => void;
  off: boolean;
  setOff: (off: boolean) => void;
}>({
  season: null,
  day: null,
  inDates: false,
  preview: false,
  setPreview: () => {},
  off: false,
  setOff: () => {},
});

export function SeasonProvider({ children }: { children: ReactNode }) {
  const [preview, setPreviewState] = useState(false);
  const [off, setOffState] = useState(false);
  // Hourly is plenty: a season turning over while the app sits open is not worth more.
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    void AsyncStorage.multiGet([PREVIEW_KEY, OFF_KEY])
      .then((rows) => {
        if (!active) return;
        const got = Object.fromEntries(rows);
        setPreviewState(got[PREVIEW_KEY] === "christmas");
        setOffState(got[OFF_KEY] === "1");
      })
      .catch(() => undefined);
    const t = setInterval(() => setToday(new Date()), 60 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const setPreview = useCallback((on: boolean) => {
    setPreviewState(on);
    if (on) setOffState(false);
    void (on
      ? AsyncStorage.multiSet([[PREVIEW_KEY, "christmas"]]).then(() => AsyncStorage.removeItem(OFF_KEY))
      : AsyncStorage.removeItem(PREVIEW_KEY)
    ).catch(() => {});
  }, []);

  const setOff = useCallback((next: boolean) => {
    setOffState(next);
    void (next ? AsyncStorage.setItem(OFF_KEY, "1") : AsyncStorage.removeItem(OFF_KEY)).catch(() => {});
  }, []);

  const inDates = isChristmas(today);
  const season: Season = !off && (inDates || preview) ? "christmas" : null;
  const day = season ? seasonDay(today) : null;
  return (
    <SeasonContext.Provider value={{ season, day, inDates, preview, setPreview, off, setOff }}>{children}</SeasonContext.Provider>
  );
}

export function useSeason() {
  return useContext(SeasonContext);
}

/** What the filled buttons throw, and the chat's "ho ho ho". */
export const FESTIVE = ["🍬", "🎁", "🍪", "❄️", "⭐"];
export const GIFTS = ["🎁", "🎄", "🍪", "🍬", "⛄", "❄️", "🔔"];
export const FIREWORKS = ["🎆", "🎇", "✨", "🥂"];
