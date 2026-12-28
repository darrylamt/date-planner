import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { DurobotOrb } from "../redesign/DurobotOrb";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { chooseAction, spotOf } from "../../lib/pop";
import { ASKS_DURO, MESSAGE_MAX, type RoomMessage } from "../../lib/rooms";
import { inBrief } from "../../lib/roomLive";

/** "@", or "@d", at the end of what is typed: Duro is about to be named. */
const NAMING = /(^|\s)@(d(?:u(?:r(?:o(?:b(?:o(?:t)?)?)?)?)?)?)?$/i;

/**
 * Writing to the group.
 *
 * One pill, as in Durobot's chat: a plus for the things a group makes
 * together (a plan, a poll), the words, and the send button. Duro's orb
 * beside it puts "@Duro" in, because that is the one word that makes it
 * answer, and typing "@" offers the same.
 */
export function GroupComposer({
  draft,
  onDraft,
  onSend,
  replying,
  replyName,
  onCancelReply,
  questions,
  onPlan,
  onPoll,
  onAskPlan,
  inputRef,
}: {
  draft: string;
  onDraft: (text: string) => void;
  onSend: (text: string) => void;
  replying: RoomMessage | null;
  replyName: string;
  onCancelReply: () => void;
  questions: { asked: number; allowance: number };
  /** Send one of my saved plans. */
  onPlan: () => void;
  onPoll: () => void;
  /** Start a message asking Duro to plan it. */
  onAskPlan: () => void;
  inputRef: React.RefObject<TextInput | null>;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    // "will" on iPhone, so the padding moves with the keyboard; Android only says after.
    const [show, hide] = Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subs = [Keyboard.addListener(show, () => setKeyboard(true)), Keyboard.addListener(hide, () => setKeyboard(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);

  const text = draft.trim();
  const asks = ASKS_DURO.test(draft);
  const left = Math.max(0, questions.allowance - questions.asked);
  const ready = text.length > 0 && text.length <= MESSAGE_MAX;
  const naming = NAMING.exec(draft);

  function callDuro() {
    void Haptics.selectionAsync();
    if (asks) return inputRef.current?.focus();
    // "Let's ask @" finishes as "Let's ask @Duro ", and an empty box starts with it.
    const next = naming ? draft.replace(NAMING, `$1@Duro `) : draft.trim() ? `${draft.trimEnd()} @Duro ` : "@Duro ";
    onDraft(next);
    inputRef.current?.focus();
  }

  const plus = useRef<View>(null);
  const turn = useRef(new Animated.Value(0)).current;
  const turned = (to: 0 | 1) => Animated.spring(turn, { toValue: to, useNativeDriver: false, speed: 24, bounciness: 8 }).start();

  function more() {
    spotOf(plus, (from) => {
      turned(1);
      chooseAction({
        title: "Add to the chat",
        from,
        // The plus is a cross for as long as the menu is up.
        onClose: () => turned(0),
        actions: [
          { text: "Ask Duro to plan it", sub: "Say the day and the budget", art: <DurobotOrb size={24} />, onPress: onAskPlan },
          { text: "Send a saved plan", sub: "For everybody to say who's in", icon: "bookmark.fill", onPress: onPlan },
          { text: "Make a poll", sub: "Where to go, or which day", icon: "chart.bar.fill", onPress: onPoll },
        ],
      });
    });
  }

  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: space.sm, paddingBottom: keyboard ? space.sm : insets.bottom + space.sm, backgroundColor: c.background, gap: space.sm }}>
      {replying ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.sm, borderLeftWidth: 3, borderLeftColor: c.accent }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption1" weight="700" tone="tint">
              {`Answering ${replyName}`}
            </Text>
            <Text variant="footnote" tone="secondary" numberOfLines={1}>
              {inBrief(replying)}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={12} accessibilityRole="button" accessibilityLabel="Stop answering this message">
            <Symbol name="xmark.circle.fill" size={20} color={c.textTertiary} />
          </Pressable>
        </View>
      ) : null}

      {naming && !asks ? (
        <Pressable
          onPress={callDuro}
          accessibilityRole="button"
          accessibilityLabel="Ask Duro in the group"
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            paddingRight: space.md,
            paddingLeft: 5,
            height: 38,
            borderRadius: radius.pill,
            backgroundColor: c.accentSoft,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <DurobotOrb size={28} />
          <Text variant="subheadline" weight="700" tone="tint">
            @Duro
          </Text>
          <Text variant="footnote" tone="secondary">
            answers the group
          </Text>
        </Pressable>
      ) : null}

      {asks ? (
        <Text variant="caption1" tone={left ? "secondary" : "red"} style={{ marginLeft: space.xs }}>
          {left
            ? `Duro will answer everyone. ${left} of ${questions.allowance} questions left this month.`
            : "This group has used Duro's questions for the month. You can still send it."}
        </Text>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
        <Pressable
          onPress={callDuro}
          accessibilityRole="button"
          accessibilityLabel="Ask Duro in the group"
          style={({ pressed }) => ({ height: 48, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
        >
          <DurobotOrb size={36} />
        </Pressable>
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "flex-end",
            gap: space.xs,
            minHeight: 48,
            paddingLeft: 5,
            paddingRight: 5,
            paddingVertical: 5,
            borderRadius: 24,
            backgroundColor: c.backgroundElement,
            borderWidth: HAIRLINE,
            borderColor: asks ? c.accent : c.border,
          }}
        >
          <Pressable
            ref={plus}
            collapsable={false}
            onPress={more}
            accessibilityRole="button"
            accessibilityLabel="Send a plan or make a poll"
            style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.backgroundSunken : "transparent" })}
          >
            <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] }) }] }}>
              <Symbol name="plus" size={18} color={c.textSecondary} weight="semibold" />
            </Animated.View>
          </Pressable>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={onDraft}
            placeholder="Message the group"
            placeholderTextColor={c.textSecondary}
            multiline
            maxLength={MESSAGE_MAX + 200}
            style={{ flex: 1, maxHeight: 120, paddingTop: 9, paddingBottom: 9, color: c.text, fontSize: 17 }}
            accessibilityLabel="Message the group"
          />
          <Pressable
            onPress={() => {
              if (!ready) return;
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onSend(text);
            }}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: ready ? c.accent : c.backgroundSunken }}
          >
            <Symbol name="arrow.up" size={18} color={ready ? c.textOnBrand : c.textSecondary} weight="semibold" />
          </Pressable>
        </View>
      </View>
      {text.length > MESSAGE_MAX ? (
        <Text variant="caption1" tone="red" style={{ marginLeft: space.xs }}>
          {`That's ${text.length - MESSAGE_MAX} letters too long to send in one go.`}
        </Text>
      ) : null}
    </View>
  );
}
