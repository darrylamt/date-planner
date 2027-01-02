import { useCallback, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ItineraryView } from "../../src/components/plan/ItineraryView";
import { OccasionThemeProvider } from "../../src/lib/useTheme";
import { fetchPlan, updateSavedItinerary } from "../../src/lib/data";
import { draftFromPlan } from "../../src/lib/repeatPlan";
import type { Itinerary, SavedPlan } from "../../src/lib/types";
import { PlanComing, PlanMissing } from "../../src/components/plan/PlanWaiting";
import { WentCard, wentWaits } from "../../src/components/plan/WentCard";

/**
 * A saved plan, opened.
 *
 * The saved list has always been able to repeat a plan, share it or delete it,
 * and never to show it. Tapping a row did nothing, so the only way back to an
 * evening you had already built was to rebuild it.
 *
 * It reuses ItineraryView rather than rendering its own version. That
 * component carries the stops, the road between them, the total, the
 * calendar export, the reservation handoff and the swap logic; a second
 * renderer would be a second place for every one of those to drift, which is
 * the failure this codebase has already had twice with menus and vibe tags.
 */
export default function SavedPlanScreen() {
  const { slug, share } = useLocalSearchParams<{ slug: string; share?: string }>();

  const [plan, setPlan] = useState<SavedPlan | null>(null);
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [failed, setFailed] = useState<"gone" | "unread" | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Its day has passed and "Did you go?" has not been answered: it opens there.
  const [asks, setAsks] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const row = await fetchPlan(String(slug));
        if (!active) return;
        if (!row) {
          setFailed("gone");
          return;
        }
        const waits = await wentWaits(row.share_slug, row.inputs.date);
        if (!active) return;
        setAsks(waits);
        setPlan(row);
        setItinerary(row.itinerary);
      } catch {
        if (active) setFailed("unread");
      }
    })();
    return () => {
      active = false;
    };
  }, [slug, attempt]);

  /*
   * Changes stick, rather than living until the screen closes.
   *
   * Written straight through rather than behind a save button: every edit
   * here is one tap on a stepper or a swap, and asking somebody to confirm
   * each one would be asking them to confirm the thing they just did.
   */
  const handleChange = useCallback(
    (next: Itinerary) => {
      setItinerary(next);
      void updateSavedItinerary(String(slug), next);
    },
    [slug]
  );

  if (failed === "gone") return <PlanMissing says="It may have been deleted, or it belongs to another account." />;
  if (failed)
    return (
      <PlanMissing
        title="Your plan didn't load"
        says="Check your connection and try again."
        onRetry={() => {
          setFailed(null);
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (!plan || !itinerary) return <PlanComing />;

  return (
    <OccasionThemeProvider occasion={plan.inputs.occasion}>
      <ItineraryView
        inputs={plan.inputs}
        top={
          <WentCard
            slug={plan.share_slug}
            date={plan.inputs.date}
            firstStop={itinerary.stops[0]?.name}
            occasion={plan.inputs.occasion}
            // Each place once, for "How was it?" after "Yes, we went".
            stops={itinerary.stops
              .filter((st, i, all) => st.venue_id && all.findIndex((x) => x.venue_id === st.venue_id) === i)
              .map((st) => ({ venueId: st.venue_id, name: st.name }))}
          />
        }
        initialNote={plan.planner_note}
        // From the Plans list's share button: straight to the share sheet, where the note and Surprise mode are.
        autoShare={share === "1"}
        startLast={asks && share !== "1"}
        itinerary={itinerary}
        onItineraryChange={handleChange}
        /*
         * "Edit my answers" on a saved plan means building another one from
         * it, not reopening a questionnaire whose answers are already spent.
         * Same motion as "Plan this again" in the list, and the same helper,
         * so the two cannot come to mean different things.
         */
        onEdit={async () => {
          await draftFromPlan(plan);
          router.push("/plan/new");
        }}
        // Already saved, so this only has to hand back the slug it has.
        onSave={async () => plan.share_slug}
        shareSlug={plan.share_slug}
        saving={false}
      />
    </OccasionThemeProvider>
  );
}
