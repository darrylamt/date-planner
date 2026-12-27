import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Button } from "../Button";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { NativeSheet } from "../native/NativeSheet";
import { listPlans } from "../../lib/data";
import type { SavedPlan } from "../../lib/types";
import { dayWords, newId, sharePlan, todayIso } from "../../lib/rooms";
import { addMessage } from "../../lib/roomLive";

/** One of my saved plans, to put to the group. The ones still to come first. */
export function PickPlanSheet({ visible, room, onClose, onSent }: { visible: boolean; room: string; onClose: () => void; onSent: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setSending(null);
    let on = true;
    void listPlans()
      .then((all) => {
        if (!on) return;
        const today = todayIso();
        const ahead = all.filter((p) => p.inputs.date >= today).sort((a, b) => a.inputs.date.localeCompare(b.inputs.date));
        const past = all.filter((p) => p.inputs.date < today);
        setPlans([...ahead, ...past].slice(0, 40));
      })
      .catch(() => on && setError("Your plans didn't load. Check your connection and try again."));
    return () => {
      on = false;
    };
  }, [visible]);

  async function send(p: SavedPlan) {
    if (sending) return;
    void Haptics.selectionAsync();
    setSending(p.share_slug);
    setError(null);
    const r = await sharePlan(room, p.share_slug, newId());
    setSending(null);
    if (!r.ok) return setError(r.message);
    addMessage(room, r.message);
    onClose();
    onSent();
  }

  return (
    <NativeSheet visible={visible} onClose={onClose} detents={["medium", "large"]}>
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: GUTTER, paddingVertical: space.md, borderBottomWidth: HAIRLINE, borderBottomColor: c.border }}>
          <Text variant="headline">Send a saved plan</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Symbol name="xmark.circle.fill" size={28} color={c.textTertiary} />
          </Pressable>
        </View>
        {error ? (
          <Text variant="footnote" tone="red" style={{ paddingHorizontal: GUTTER, paddingTop: space.md }}>
            {error}
          </Text>
        ) : null}
        <ScrollView contentContainerStyle={{ padding: GUTTER, paddingBottom: insets.bottom + space.xl, gap: space.sm }}>
          {plans === null && !error ? <ActivityIndicator color={c.textSecondary} style={{ marginTop: space.xl }} /> : null}
          {plans?.length === 0 ? (
            <View style={{ alignItems: "center", gap: space.md, paddingVertical: space.xl }}>
              <Text variant="body" tone="secondary" center>
                You haven&apos;t saved a plan yet. Make one, or write @Duro in the group and ask for a night out.
              </Text>
              <Button
                title="Plan a night"
                size="medium"
                style={{ alignSelf: "center" }}
                onPress={() => {
                  onClose();
                  router.push("/plan/new");
                }}
              />
            </View>
          ) : null}
          {plans?.map((p) => {
            const image = p.itinerary.stops[0]?.image_url;
            const past = p.inputs.date < todayIso();
            return (
              <Pressable
                key={p.id}
                onPress={() => void send(p)}
                disabled={sending !== null}
                accessibilityRole="button"
                accessibilityLabel={`Send ${p.itinerary.title}, ${dayWords(p.inputs.date)}`}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  padding: space.sm,
                  paddingRight: space.md,
                  borderRadius: radius.card,
                  backgroundColor: c.backgroundElement,
                  opacity: (sending && sending !== p.share_slug) || pressed ? 0.6 : past ? 0.7 : 1,
                })}
              >
                {image ? (
                  <Image source={{ uri: image }} style={{ width: 54, height: 54, borderRadius: 14, backgroundColor: c.backgroundSunken }} contentFit="cover" />
                ) : (
                  <View style={{ width: 54, height: 54, borderRadius: 14, backgroundColor: c.backgroundSunken, alignItems: "center", justifyContent: "center" }}>
                    <Symbol name="calendar" size={20} color={c.textTertiary} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="headline" numberOfLines={1}>
                    {p.itinerary.title}
                  </Text>
                  <Text variant="footnote" tone="secondary" numberOfLines={1}>
                    {`${dayWords(p.inputs.date)}${past ? ", passed" : ""} · ${p.itinerary.stops.length} ${p.itinerary.stops.length === 1 ? "stop" : "stops"}`}
                  </Text>
                </View>
                {sending === p.share_slug ? <ActivityIndicator color={c.accent} /> : <Symbol name="paperplane.fill" size={17} color={c.accent} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </NativeSheet>
  );
}
