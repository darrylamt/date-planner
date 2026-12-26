import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Button } from "../Button";
import { Toggle } from "../Toggle";
import { GUTTER, HAIRLINE, radius, space, type as typeScale } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { NativeSheet } from "../native/NativeSheet";
import { newId, startPoll } from "../../lib/rooms";
import { addMessage } from "../../lib/roomLive";

const QUESTION_MAX = 200;
const OPTION_MAX = 80;
const MOST = 8;

/** A question for the group and what to choose from. Full height: it is typed. */
export function PollSheet({ visible, room, onClose, onSent }: { visible: boolean; room: string; onClose: () => void; onSent: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(false);
    setError(null);
  }, [visible]);

  const filled = options.map((o) => o.trim()).filter(Boolean);
  // Two the same would split one choice's votes.
  const twice = new Set(filled.map((o) => o.toLowerCase())).size !== filled.length;
  const ready = question.trim().length > 0 && filled.length >= 2 && !twice && !busy;

  const change = (i: number, text: string) => {
    const next = options.map((o, at) => (at === i ? text.slice(0, OPTION_MAX) : o));
    // Typing in the last one makes room for another.
    if (i === next.length - 1 && text.trim() && next.length < MOST) next.push("");
    setOptions(next);
  };

  async function send() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const r = await startPoll(room, { client_id: newId(), question: question.trim().slice(0, QUESTION_MAX), options: filled, multiple });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addMessage(room, r.message);
    onClose();
    onSent();
  }

  const field = { flex: 1, color: c.text, fontSize: typeScale.body.fontSize, paddingVertical: space.md } as const;

  return (
    <NativeSheet visible={visible} onClose={onClose} detents={["large"]}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: GUTTER, paddingVertical: space.md, borderBottomWidth: HAIRLINE, borderBottomColor: c.border }}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text variant="body" tone="tint">
              Cancel
            </Text>
          </Pressable>
          <Text variant="headline">New poll</Text>
          <Button title="Send" size="small" onPress={() => void send()} disabled={!ready} loading={busy} />
        </View>
        <ScrollView contentContainerStyle={{ padding: GUTTER, paddingBottom: insets.bottom + space.xl, gap: space.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ borderRadius: radius.card, backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border, paddingHorizontal: space.lg }}>
            <TextInput
              value={question}
              onChangeText={(t) => setQuestion(t.slice(0, QUESTION_MAX))}
              placeholder="Ask the group something"
              placeholderTextColor={c.textTertiary}
              multiline
              autoFocus
              style={{ ...field, fontSize: 19, minHeight: 56 }}
              accessibilityLabel="The question"
            />
          </View>

          <View style={{ borderRadius: radius.card, backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border, overflow: "hidden" }}>
            {options.map((o, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, borderTopWidth: i ? HAIRLINE : 0, borderTopColor: c.border }}>
                <Symbol name={multiple ? "square" : "circle"} size={18} color={c.textTertiary} />
                <TextInput
                  value={o}
                  onChangeText={(t) => change(i, t)}
                  placeholder={i < 2 ? `Choice ${i + 1}` : "Add another choice"}
                  placeholderTextColor={c.textTertiary}
                  style={field}
                  returnKeyType="next"
                  accessibilityLabel={`Choice ${i + 1}`}
                />
                {options.length > 2 && o ? (
                  <Pressable onPress={() => setOptions(options.filter((_, at) => at !== i))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${o}`}>
                    <Symbol name="minus.circle.fill" size={20} color={c.textTertiary} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="body">Let people pick more than one</Text>
              <Text variant="footnote" tone="secondary">
                Good for &ldquo;which days work?&rdquo;
              </Text>
            </View>
            <Toggle value={multiple} onValueChange={setMultiple} accessibilityLabel="Let people pick more than one" />
          </View>

          <Text variant="footnote" tone={twice ? "red" : "secondary"}>
            {twice ? "Two of those choices are the same." : "Everybody in the group sees who chose what."}
          </Text>
          {error ? (
            <Text variant="footnote" tone="red">
              {error}
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </NativeSheet>
  );
}
