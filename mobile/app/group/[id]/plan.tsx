import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text } from "../../../src/components/Text";
import { Symbol } from "../../../src/components/Symbol";
import { ActionBar, Button } from "../../../src/components/Button";
import { SkeletonPlan } from "../../../src/components/Skeleton";
import { Toast } from "../../../src/components/Toast";
import { ItineraryView } from "../../../src/components/plan/ItineraryView";
import { AnswerRow } from "../../../src/components/groups/GroupPlanCard";
import { homeBackOption } from "../../../src/components/HomeBack";
import { GUTTER, space } from "../../../src/theme";
import { OccasionThemeProvider, useTheme } from "../../../src/lib/useTheme";
import { savePlan } from "../../../src/lib/data";
import { trackStops } from "../../../src/lib/signals";
import { addMessage, rereadDetails, useRoom, vote } from "../../../src/lib/roomLive";
import { answerPlan, fetchSharedPlan, firstName, newId, runsIt, settleOn, sharePlan, type FullPlan, type RoomMessage } from "../../../src/lib/rooms";
import type { Itinerary } from "../../../src/lib/types";

/** What makes it another plan: where, when, and what is ordered. Not that somebody tapped Reserve. */
const shapeOf = (it: Itinerary) => JSON.stringify(it.stops.map((s) => [s.venue_id ?? s.name, s.arrival_time, (s.orders ?? []).map((o) => [o.item, o.qty, o.price_ghs])]));

/**
 * A plan in a group, opened (groups, 26 Dec 2026).
 *
 * The same ItineraryView as every other plan, with the group's bar under it:
 * who is in, keep it in my own plans, and settle on it. Swapping a stop here
 * changes nobody else's copy: it is offered back to the group as another
 * plan, so nobody's Saturday moves without being asked.
 */
export default function GroupPlanScreen() {
  const { id, plan: planId, message: said } = useLocalSearchParams<{ id: string; plan: string; message?: string }>();
  const c = useTheme();
  const { details, messages, known } = useRoom(id);
  const [plan, setPlan] = useState<FullPlan | null>(null);
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Its card, when the chat has not loaded that far back. */
  const [apart, setApart] = useState<RoomMessage | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "send" | "settle" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const doneWithToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    setFailed(null);
    const r = await fetchSharedPlan(id, planId);
    if (!r.ok) return setFailed(r.message);
    setPlan(r.plan);
    setItinerary(r.plan.itinerary);
  }, [id, planId]);
  useEffect(() => {
    void load();
  }, [load]);

  const header = <Stack.Screen options={{ title: plan?.title ?? "", ...homeBackOption() }} />;
  if (failed) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", paddingHorizontal: GUTTER, gap: space.lg }}>
        {header}
        <Text variant="title3" center>
          That plan didn&apos;t open
        </Text>
        <Text variant="body" tone="secondary" center>
          {failed}
        </Text>
        <Button title="Try again" size="medium" style={{ alignSelf: "center" }} onPress={() => void load()} />
      </View>
    );
  }
  if (!plan || !itinerary || !details) {
    return (
      <>
        {header}
        <SkeletonPlan />
      </>
    );
  }

  const { room, me } = details;
  const card = messages.find((m) => m.kind === "plan" && m.meta.plan?.id === planId) ?? apart;
  const listed = details.plans.find((p) => p.plan.id === planId);
  const messageId = card?.id ?? listed?.message_id ?? (Number(said) || null);
  const votes = card?.meta.votes ?? listed?.votes;
  const chosen = card ? Boolean(card.meta.chosen) : (listed?.chosen ?? plan.chosen);
  const from = card?.user_id ?? listed?.user_id ?? null;
  const open = !room.archived && room.paid;
  const changed = shapeOf(itinerary) !== shapeOf(plan.itinerary);

  async function answer(option: number | null) {
    if (!messageId) return;
    // In the chat already: shown at once there and here, and put back if it did not save.
    if (card && card !== apart) {
      const r = await vote(id, card, option === null ? [] : [option]);
      if (!r.ok) setToast(r.message);
      return;
    }
    const r = await answerPlan(id, messageId, option);
    if (!r.ok) return setToast(r.message);
    setApart(r.message);
    void rereadDetails(id);
  }

  async function settle() {
    setBusy("settle");
    const r = await settleOn(id, planId, !chosen);
    setBusy(null);
    if (!r.ok) return setToast(r.message);
    if (r.message && card && card !== apart) addMessage(id, r.message);
    else setApart(r.message);
    void rereadDetails(id);
    setToast(chosen ? "Open again. Nothing is settled for that day." : "Settled. Everybody has been told.");
  }

  /** Into this person's own plans, as it is on the screen now. Its link, or null with the reason said. */
  async function keep(): Promise<string | null> {
    if (saved) return saved;
    try {
      const slug = await savePlan(plan!.inputs, itinerary!);
      setSaved(slug);
      trackStops("saved", itinerary, plan!.inputs.occasion);
      return slug;
    } catch {
      setToast("That didn't save. Check your connection and try again.");
      return null;
    }
  }

  async function save() {
    if (saved) return router.push(`/plan/${saved}`);
    setBusy("save");
    const slug = await keep();
    setBusy(null);
    if (slug) setToast("Saved. It's in your plans, with a reminder before it.");
  }

  async function send() {
    setBusy("send");
    const slug = await keep();
    const r = slug ? await sharePlan(id, slug, newId()) : null;
    setBusy(null);
    if (!r) return;
    if (!r.ok) return setToast(r.message);
    addMessage(id, r.message);
    router.dismissTo({ pathname: "/group/[id]", params: { id } });
  }

  const who = from ? (from === me.id ? "you" : firstName(known[from]?.name ?? "somebody")) : "Duro";
  return (
    <OccasionThemeProvider occasion={plan.inputs.occasion}>
      {header}
      <ItineraryView
        inputs={plan.inputs}
        itinerary={itinerary}
        onItineraryChange={(next) => {
          setItinerary(next);
          // What was saved is no longer what is on the screen.
          if (shapeOf(next) !== shapeOf(itinerary)) setSaved(null);
        }}
        onEdit={() => undefined}
        hideEditButton
        onSave={keep}
        shareSlug={null}
        saving={busy !== null}
        top={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: GUTTER, paddingTop: space.lg, marginBottom: -space.sm }}>
            <Symbol name={chosen ? "checkmark.circle.fill" : "person.3.fill"} size={14} color={c.accent} />
            <Text variant="footnote" weight="700" tone="tint" style={{ flex: 1 }}>
              {chosen ? `${room.name} settled on this` : from ? `Sent to ${room.name} by ${who}` : `Made for ${room.name} by Duro`}
            </Text>
          </View>
        }
        footer={
          <ActionBar>
            {changed ? (
              <Text variant="caption1" tone="secondary" center>
                You changed this. {room.name} still has the plan as it was sent.
              </Text>
            ) : (
              <AnswerRow votes={votes} me={me.id} people={known} onAnswer={open && messageId ? (option) => void answer(option) : null} />
            )}
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Button title={saved ? "See it in Plans" : "Save to my plans"} kind="gray" onPress={() => void save()} loading={busy === "save"} disabled={busy !== null} />
              </View>
              {changed && open ? (
                <View style={{ flex: 1 }}>
                  <Button title="Send my version" onPress={() => void send()} loading={busy === "send"} disabled={busy !== null} />
                </View>
              ) : open && runsIt(me.role) ? (
                <View style={{ flex: 1 }}>
                  <Button title={chosen ? "Un-settle it" : "Settle on it"} kind={chosen ? "gray" : "filled"} onPress={() => void settle()} loading={busy === "settle"} disabled={busy !== null} />
                </View>
              ) : null}
            </View>
          </ActionBar>
        }
      />
      <Toast message={toast} onDone={doneWithToast} />
    </OccasionThemeProvider>
  );
}
