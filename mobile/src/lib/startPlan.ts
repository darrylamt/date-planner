import { router } from "expo-router";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { notice } from "./pop";
import type { PlanEntry, PlanInputs } from "./types";

/**
 * Goes ahead, or asks first when that would replace work they have not saved.
 *
 * A saved plan is kept in Plans, so starting another loses nothing and
 * warning about it only teaches people to ignore the warning.
 */
async function replacing(go: () => void): Promise<void> {
  const draft = await loadDraft();
  if (!draft?.inputs || draft.shareSlug || !(draft.itinerary || draft.step)) return go();
  // Replacing real work should never be silent.
  notice(
    "Start a new plan?",
    draft.itinerary
      ? "Your current plan will be replaced. Save or share it first if you want to keep it."
      : "Your answers so far will be discarded.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Start new", style: "destructive", onPress: go },
    ]
  );
}

/**
 * Starts a NEW plan from anywhere.
 *
 * Shared by the + button and the occasion cards so the confirmation cannot
 * drift between them. Resuming is the In progress card's job and nothing
 * else's, when every entry point resumed, a finished plan made it impossible
 * to start another.
 */
export async function startNewPlan(
  occasion?: PlanInputs["occasion"],
  entry?: PlanEntry,
  /** A night already decided, like Halloween: the day (YYYY-MM-DD) and start (HH:MM). Round a film: which, the showing, and how long. Round a place: which. */
  preset?: { date?: string; start?: string; eventId?: string; film?: string; showing?: string; hours?: number; venueId?: string }
): Promise<void> {
  // entry says which door this was (0085), so the Home redesign can be judged by use.
  const from = entry ? `&from=${entry}` : "";
  const when = `${preset?.date ? `&date=${preset.date}` : ""}${preset?.start ? `&start=${encodeURIComponent(preset.start)}` : ""}${preset?.eventId ? `&event=${preset.eventId}` : ""}${preset?.film ? `&film=${preset.film}` : ""}${preset?.showing ? `&showing=${preset.showing}` : ""}${preset?.hours ? `&hours=${preset.hours}` : ""}${preset?.venueId ? `&place=${preset.venueId}` : ""}`;
  const href = occasion
    ? `/plan/new?fresh=1&occasion=${occasion}${from}${when}`
    : `/plan/new?fresh=1${from}${when}`;

  await replacing(() => router.push(href));
}

/*
 * The answers Home hands the planner, so its first frame is already the right
 * one. They are in the draft too, which is where the planner finds them if it
 * is ever opened again without these.
 */
let handed: PlanInputs | null = null;
export const handedAnswers = (): PlanInputs | null => handed;

/**
 * Home's photo (1 Jan 2027): every question is answered on its tags, so the
 * plan is built at once, or the optional questions are opened first. `ready`
 * runs once it is agreed that nothing unsaved is in the way, and can stop it.
 */
export async function planFromHome(inputs: PlanInputs, then: "build" | "more", ready?: () => Promise<boolean>): Promise<void> {
  await replacing(() => {
    void (async () => {
      if (ready && !(await ready())) return;
      await clearDraft();
      await saveDraft({ inputs, step: 0, itinerary: null, shareSlug: null });
      handed = inputs;
      router.push(`/plan/new?${then}=1`);
    })();
  });
}
