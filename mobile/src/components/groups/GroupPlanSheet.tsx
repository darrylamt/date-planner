import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Button } from "../Button";
import { SkeletonOffer } from "../Skeleton";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useLook } from "../../lib/appearance";
import { NativeSheet } from "../native/NativeSheet";
import { Display } from "../look";
import { BILLER, CANCEL_SHORT, MANAGE_URL, STORE_ACCOUNT } from "../../lib/store";
import { SITE_URL } from "../../lib/site";
import { configurePurchases, fetchOffer, membership, purchase, purchasesAvailable, restore, type Membership, type Offer } from "../../lib/purchases";
import { changeRoom, type GroupPlan } from "../../lib/rooms";
import { refreshGroups } from "../../lib/groupList";
import { rereadDetails } from "../../lib/roomLive";

/** What one person's group plan covers. The server's numbers (src/lib/rooms.ts); shown before they are known. */
const GROUPS = 3;
const PEOPLE = 12;
const QUESTIONS = 100;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * The group plan (groups, 26 Dec 2026): one person pays, everybody in the
 * group writes and asks Duro, and nobody else pays anything.
 *
 * Shown before somebody can start a group, to anyone who takes over paying
 * for one that has lapsed, and from the group's details to whoever pays.
 * The server decides whether the plan is active (the store tells RevenueCat,
 * RevenueCat tells our webhook), so after buying this asks the server until
 * it says so.
 */
export function GroupPlanSheet({
  visible,
  room,
  onClose,
  onReady,
}: {
  visible: boolean;
  /** Taking over paying for this group, once the plan is active. */
  room?: { id: string; name: string } | null;
  onClose: () => void;
  /** The plan is active, and `room` is covered if there was one. */
  onReady: () => void;
}) {
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<GroupPlan | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [member, setMember] = useState<Membership | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"buy" | "restore" | "pay" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const open = useRef(visible);
  useEffect(() => {
    open.current = visible;
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    setNote(null);
    setLoading(true);
    let on = true;
    void (async () => {
      const [groups] = await Promise.all([refreshGroups({ force: true }), configurePurchases()]);
      const [found, has] = await Promise.all([fetchOffer("group"), groups.plan?.active ? membership("group") : null]);
      if (!on) return;
      setPlan(groups.plan);
      setOffer(found);
      setMember(has);
      setLoading(false);
    })();
    return () => {
      on = false;
    };
  }, [visible]);

  /** Bought or restored: the server hears from the store in its own time, usually within seconds. */
  async function waitForPlan(): Promise<boolean> {
    for (let i = 0; i < 20; i += 1) {
      const groups = await refreshGroups({ force: true });
      if (groups.plan?.active) {
        setPlan(groups.plan);
        return true;
      }
      if (!open.current) return false;
      await wait(1500);
    }
    return false;
  }

  /** Put this group on my plan. */
  async function cover(): Promise<boolean> {
    if (!room) return true;
    setBusy("pay");
    const r = await changeRoom(room.id, { action: "pay" });
    setBusy(null);
    if (!r.ok) {
      setNote(r.message);
      return false;
    }
    void rereadDetails(room.id);
    void refreshGroups({ force: true });
    return true;
  }

  async function finish(active: boolean) {
    if (!active) {
      setNote("It's paid, but we haven't heard from the store yet. It can take a minute; open this again shortly.");
      return;
    }
    if (!(await cover())) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onReady();
  }

  async function buy() {
    if (!offer) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBusy("buy");
    setNote(null);
    const r = await purchase(offer, "group");
    if (r !== "bought") {
      setBusy(null);
      if (r === "failed") setNote("That did not go through. Nothing has been charged.");
      else if (r === "unavailable") setNote("The store is not available in this build yet.");
      return;
    }
    setNote("Thank you. Setting your group plan up now.");
    const active = await waitForPlan();
    setBusy(null);
    await finish(active);
  }

  async function restorePurchases() {
    if (!purchasesAvailable()) return setNote("Subscriptions are not available in this build yet.");
    setBusy("restore");
    setNote(null);
    const r = await restore("group");
    if (r !== "restored") {
      setBusy(null);
      return setNote(r === "nothing" ? `No group plan found on this ${STORE_ACCOUNT}.` : "Could not reach the store just now.");
    }
    const active = await waitForPlan();
    setBusy(null);
    await finish(active);
  }

  const active = plan?.active ?? false;
  const covering = plan?.covering ?? 0;
  const covers = plan?.covers ?? GROUPS;
  const until = plan?.until ? new Date(plan.until).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;

  return (
    <NativeSheet visible={visible} onClose={onClose} detents={["large"]}>
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={{ alignItems: "flex-end", paddingHorizontal: GUTTER, paddingTop: space.md }}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Symbol name="xmark.circle.fill" size={28} color={c.textTertiary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: insets.bottom + space.xl, gap: space.xl }}>
          <View style={{ gap: space.sm }}>
            <Display size={34} weight="800">
              {active ? "Your group plan" : "One plan, the whole group"}
            </Display>
            <Text variant="body" tone="secondary">
              {active
                ? until
                  ? `Active until ${until}${member && !member.renews ? ", and it won't renew" : ""}. It covers ${covering} of ${covers} groups.`
                  : `It covers ${covering} of ${covers} groups.`
                : room
                  ? `${room.name} needs somebody to pay for it. Take it on and everyone can write again.`
                  : "You pay for the group. Everyone you invite joins free, and they never need a subscription."}
            </Text>
          </View>

          <View style={{ borderRadius: radius.card, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge, padding: space.lg, gap: space.lg }}>
            <Perk icon="person.3.fill" title={`Up to ${covers} groups, ${PEOPLE} people in each`} body="Keep one for good, or make one for a single outing and it tidies itself away after." />
            <Perk icon="bubble.left.and.bubble.right.fill" title="Chat, polls and plans in one place" body="Send places, vote on them, see who's in, and settle on the plan." />
            <Perk icon="sparkles" title={`${plan?.allowance ?? QUESTIONS} questions a month for Duro`} body="Write @Duro in a group and it answers everybody, with real places and real prices." />
          </View>

          {loading ? (
            <SkeletonOffer />
          ) : active ? (
            <View style={{ gap: space.sm }}>
              {room ? (
                <Button title={`Pay for ${room.name}`} onPress={() => void cover().then((ok) => ok && onReady())} loading={busy === "pay"} disabled={busy !== null || covering >= covers} />
              ) : (
                <Button title="Start a group" onPress={onReady} disabled={covering >= covers} />
              )}
              {covering >= covers ? (
                <Text variant="footnote" tone="secondary" center>
                  Your plan already covers {covers} groups. Archive one to make room.
                </Text>
              ) : null}
              {plan && !plan.granted ? <Button title="Change or cancel" kind="plain" onPress={() => void Linking.openURL(MANAGE_URL)} /> : null}
            </View>
          ) : offer ? (
            <View>
              <View style={{ alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.xs }}>
                  <Text variant="title1" weight="800">
                    {offer.trialDays > 0 ? "Free" : offer.intro ? offer.intro.priceString : offer.priceString}
                  </Text>
                  <Text variant="subheadline" tone="secondary">
                    {offer.trialDays > 0 ? `for ${offer.trialDays} days` : offer.intro ? `for the first ${offer.intro.span}` : `per ${offer.period}`}
                  </Text>
                </View>
                {offer.trialDays > 0 || offer.intro ? (
                  <Text variant="footnote" tone="secondary" style={{ marginTop: 2 }}>
                    {`then ${offer.priceString} per ${offer.period}`}
                  </Text>
                ) : null}
              </View>
              <Button
                title={busy === "buy" ? "One moment…" : room ? `Pay for ${room.name}` : "Get the group plan"}
                onPress={() => void buy()}
                disabled={busy !== null}
                loading={busy === "buy"}
                style={{ marginTop: space.lg }}
              />
              {/* The length, the price and that it continues: in the sentence, as App Review asks (3.1.2). */}
              <Text variant="caption1" tone="tertiary" center style={{ marginTop: space.sm }}>
                {`${offer.priceString} per ${offer.period} for one person; the group pays nothing else. Renews automatically until cancelled. Cancel any time ${CANCEL_SHORT}. ${BILLER} takes the payment.`}
              </Text>
            </View>
          ) : (
            <Text variant="body" tone="secondary" center>
              {purchasesAvailable() ? "Group plans aren't on sale just yet. Check back soon." : "Subscriptions are not available in this build yet."}
            </Text>
          )}

          {note ? (
            <Text variant="footnote" center>
              {note}
            </Text>
          ) : null}

          <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: space.lg, paddingTop: space.md, borderTopWidth: HAIRLINE, borderTopColor: c.border }}>
            <LinkWord label={busy === "restore" ? "Checking…" : "Restore Purchases"} onPress={() => void restorePurchases()} disabled={busy !== null} />
            <LinkWord label="Terms" onPress={() => void Linking.openURL(`${SITE_URL}/terms`)} />
            <LinkWord label="Privacy" onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)} />
          </View>
        </ScrollView>
      </View>
    </NativeSheet>
  );
}

function Perk({ icon, title, body }: { icon: "person.3.fill" | "bubble.left.and.bubble.right.fill" | "sparkles"; title: string; body: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: space.md }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Symbol name={icon} size={17} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="subheadline" weight="700">
          {title}
        </Text>
        <Text variant="footnote" tone="secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

function LinkWord({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button">
      <Text variant="caption1" weight="600" tone="tint">
        {label}
      </Text>
    </Pressable>
  );
}
