import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { GroupMark } from "./Face";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { NativeSheet } from "../native/NativeSheet";
import { canWriteIn, useGroups } from "../../lib/groupList";
import { newId, peopleCount, say, sharePlan, type ListedRoom } from "../../lib/rooms";
import { addMessage } from "../../lib/roomLive";

/** What is being sent to a group: a place, an event, or a saved plan. */
export type Sending = { kind: "venue" | "event"; id: string; name: string } | { kind: "plan"; slug: string; name: string };

/** True when this person has a group they can write in, so "send to a group" is worth offering. */
export function useHasGroups(): boolean {
  const { open, rooms } = useGroups();
  return open && rooms.some(canWriteIn);
}

/** Which group to send it to. Every one they can write in, newest first as they come. */
export function SendToGroupSheet({ sending, onClose }: { sending: Sending | null; onClose: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { rooms } = useGroups();
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const places = rooms.filter(canWriteIn);

  async function send(room: ListedRoom) {
    if (!sending || busy) return;
    void Haptics.selectionAsync();
    setBusy(room.id);
    setError(null);
    const r = sending.kind === "plan" ? await sharePlan(room.id, sending.slug, newId()) : await say(room.id, { client_id: newId(), body: "", ...(sending.kind === "venue" ? { venue_id: sending.id } : { event_id: sending.id }) });
    setBusy(null);
    if (!r.ok) return setError(r.message);
    addMessage(room.id, r.message);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSent(room.id);
    // A moment to see it went, then into the conversation it started.
    setTimeout(() => {
      onClose();
      setSent(null);
      setTimeout(() => router.push(`/group/${room.id}`), 320);
    }, 500);
  }

  return (
    <NativeSheet visible={sending !== null} onClose={onClose} detents={["medium", "large"]}>
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: GUTTER, paddingVertical: space.md, borderBottomWidth: HAIRLINE, borderBottomColor: c.border }}>
          <View style={{ flex: 1 }}>
            <Text variant="headline">Send to a group</Text>
            <Text variant="footnote" tone="secondary" numberOfLines={1}>
              {sending?.name ?? ""}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Symbol name="xmark.circle.fill" size={28} color={c.textTertiary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: GUTTER, paddingBottom: insets.bottom + space.xl, gap: space.sm }}>
          {error ? (
            <Text variant="footnote" tone="red">
              {error}
            </Text>
          ) : null}
          {places.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => void send(r)}
              disabled={busy !== null || sent !== null}
              accessibilityRole="button"
              accessibilityLabel={`Send to ${r.name}`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.card, backgroundColor: c.backgroundElement, opacity: pressed ? 0.7 : 1 })}
            >
              <GroupMark id={r.id} name={r.name} size={44} />
              <View style={{ flex: 1 }}>
                <Text variant="headline" numberOfLines={1}>
                  {r.name}
                </Text>
                <Text variant="footnote" tone="secondary">
                  {peopleCount(r.people)}
                </Text>
              </View>
              {busy === r.id ? (
                <ActivityIndicator color={c.accent} />
              ) : (
                <Symbol name={sent === r.id ? "checkmark.circle.fill" : "paperplane.fill"} size={sent === r.id ? 24 : 17} color={c.accent} />
              )}
            </Pressable>
          ))}
          {places.length === 0 ? (
            <Text variant="body" tone="secondary" center style={{ paddingVertical: space.xl }}>
              You have no group you can write in just now.
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </NativeSheet>
  );
}
