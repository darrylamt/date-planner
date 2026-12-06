import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Button } from "../Button";
import { useTheme } from "../../lib/useTheme";
import { GUTTER, radius, space } from "../../theme";
import { reviewAction } from "../../lib/api";
import { SITE_URL } from "../../lib/site";

const RULES_SEEN = "duro.review-rules.v1";
const PRICE: { id: "yes" | "higher" | "lower"; label: string }[] = [
  { id: "yes", label: "About right" },
  { id: "higher", label: "It cost more" },
  { id: "lower", label: "It cost less" },
];

/*
 * Writing (or editing) a review of a venue (0120, owner 6 Dec 2026): a few
 * words, and "Was the price right?", which tells us when a menu has gone out
 * of date. The short rules show above the box the first time, as Apple asks
 * for anything people post. From a plan, the review is tied to it.
 */
export function ReviewSheet({
  visible,
  venueId,
  venueName,
  planSlug,
  initial,
  onClose,
  onSaved,
}: {
  visible: boolean;
  venueId: string;
  venueName: string;
  planSlug?: string;
  initial?: { body: string; priceRight: "yes" | "higher" | "lower" | null } | null;
  onClose: () => void;
  onSaved?: (message: string) => void;
}) {
  const c = useTheme();
  const [body, setBody] = useState(initial?.body ?? "");
  const [price, setPrice] = useState<"yes" | "higher" | "lower" | null>(initial?.priceRight ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setBody(initial?.body ?? "");
    setPrice(initial?.priceRight ?? null);
    setError(null);
    void AsyncStorage.getItem(RULES_SEEN).then((v) => setShowRules(!v)).catch(() => setShowRules(true));
  }, [visible, initial?.body, initial?.priceRight]);

  async function post() {
    if (body.trim().length < 3) return setError("A few words, please.");
    setBusy(true);
    setError(null);
    const r = await reviewAction({ action: "review", venueId, body: body.trim(), priceRight: price, ...(planSlug ? { planSlug } : {}) });
    setBusy(false);
    if (!r.ok) return setError(r.message ?? "That didn't send. Try again.");
    void AsyncStorage.setItem(RULES_SEEN, "1").catch(() => undefined);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(r.message ?? "Thanks, it's up.");
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: GUTTER, gap: space.md }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="title3">{initial ? "Edit your review" : `How was ${venueName}?`}</Text>
            <Button title="Cancel" kind="plain" size="small" onPress={onClose} />
          </View>
          {showRules ? (
            <View style={{ padding: space.md, borderRadius: radius.card, backgroundColor: c.backgroundElement, gap: 4 }}>
              <Text variant="subheadline" weight="600">
                Before you post
              </Text>
              <Text variant="footnote" tone="secondary">
                Write about your own visit, honestly. Others see your first name and initial. No abuse, personal or tribal attacks, made-up claims, phone numbers or links: those are held or removed.{" "}
                <Text variant="footnote" tone="tint" onPress={() => void Linking.openURL(`${SITE_URL}/terms`)}>
                  The rules
                </Text>
              </Text>
            </View>
          ) : null}
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What was good, what wasn't, what to order"
            placeholderTextColor={c.textSecondary}
            multiline
            maxLength={1200}
            style={{ minHeight: 140, textAlignVertical: "top", padding: space.md, borderRadius: radius.card, backgroundColor: c.backgroundElement, color: c.text, fontSize: 16 }}
          />
          <Text variant="subheadline" weight="600">
            Was the price right?
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {PRICE.map((p) => {
              const on = price === p.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setPrice(on ? null : p.id)}
                  style={{ paddingHorizontal: space.md, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundElement }}
                >
                  <Text variant="subheadline" weight="600" style={{ color: on ? c.textOnBrand : c.text }}>
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {error ? (
            <Text variant="footnote" style={{ color: c.danger }}>
              {error}
            </Text>
          ) : null}
          <Button title={initial ? "Save" : "Post review"} loading={busy} onPress={() => void post()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
