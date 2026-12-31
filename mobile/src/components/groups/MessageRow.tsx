import { Fragment, memo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Rise } from "../motion";
import { ChatCards, SentCard } from "../chat/ChatCards";
import { EventsList, SeeAll } from "../chat/EventsList";
import { ChatText } from "../chat/ChatText";
import { FACE, TypingBubble } from "../chat/Typing";
import { DurobotOrb } from "../redesign/DurobotOrb";
import { Face } from "./Face";
import { PollCard } from "./PollCard";
import { GroupPlanCard } from "./GroupPlanCard";
import { HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { byDuro, firstName, type Person, type RoomMessage } from "../../lib/rooms";
import { inBrief, waitingFor, type Outgoing } from "../../lib/roomLive";

const R = 20;
const TIGHT = 6;
const LONG_PRESS = 280;

/** "17:05", under the last of a run. */
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Whether two messages belong to one run: the same person, close together, on the same day. */
export function sameRun(a: RoomMessage | undefined, b: RoomMessage | undefined): boolean {
  if (!a || !b || a.kind === "system" || b.kind === "system") return false;
  if (byDuro(a) !== byDuro(b) || a.user_id !== b.user_id) return false;
  const [x, y] = [Date.parse(a.created_at), Date.parse(b.created_at)];
  return Math.abs(x - y) < 5 * 60_000 && new Date(x).toDateString() === new Date(y).toDateString();
}

/* ── words, with the links and @Duro in them ─────────────────────────── */

const LINK = /https?:\/\/[^\s<>"')\]]+/gi;
const DURO = /(^|[^\w@.])(@duro(?:bot)?)\b/gi;

/** Somebody's own words: links to tap, @Duro in bold, everything else as typed. */
function Said({ text, tone, onLongPress }: { text: string; tone: "label" | "onTint"; onLongPress: () => void }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  const plain = (s: string, key: string) => {
    // @Duro in bold, so a message that asked is plain to see.
    let at = 0;
    for (const m of s.matchAll(DURO)) {
      const start = (m.index ?? 0) + m[1].length;
      if (start > at) parts.push(<Fragment key={`${key}:${at}`}>{s.slice(at, start)}</Fragment>);
      parts.push(
        <Text key={`${key}@${start}`} tone={tone} weight="700">
          {m[2]}
        </Text>
      );
      at = start + m[2].length;
    }
    if (at < s.length) parts.push(<Fragment key={`${key}:${at}:end`}>{s.slice(at)}</Fragment>);
  };
  for (const m of text.matchAll(LINK)) {
    const start = m.index ?? 0;
    // A full stop at the end of a sentence is the sentence's, not the link's.
    const href = m[0].replace(/[.,;:!?]+$/, "");
    if (start > last) plain(text.slice(last, start), `t${start}`);
    parts.push(
      <Text
        key={`l${start}`}
        tone={tone}
        style={{ textDecorationLine: "underline" }}
        onPress={() => void Linking.openURL(href).catch(() => undefined)}
        onLongPress={onLongPress}
        accessibilityRole="link"
      >
        {href}
      </Text>
    );
    last = start + href.length;
  }
  if (last < text.length) plain(text.slice(last), "end");
  return (
    <Text variant="body" tone={tone}>
      {parts}
    </Text>
  );
}

/** The message being answered, above the answer. Tapping it goes to it. */
export function Quote({ name, text, onTint, onPress, onLongPress }: { name: string; text: string; onTint?: boolean; onPress?: () => void; onLongPress?: () => void }) {
  const c = useTheme();
  const edge = onTint ? c.textOnBrand : c.accent;
  return (
    <Pressable
      disabled={!onPress && !onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={LONG_PRESS}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`Answering ${name}: ${text}`}
      style={{ borderLeftWidth: 3, borderLeftColor: edge, paddingLeft: space.sm, marginBottom: space.xs + 2, opacity: onTint ? 0.9 : 1 }}
    >
      <Text variant="caption1" weight="700" style={{ color: edge }} numberOfLines={1}>
        {name}
      </Text>
      <Text variant="footnote" numberOfLines={2} style={{ color: onTint ? c.textOnBrand : c.textSecondary }}>
        {text}
      </Text>
    </Pressable>
  );
}

/* ── the rows ─────────────────────────────────────────────────────────── */

export interface RowProps {
  m: RoomMessage;
  me: string;
  /** First and last of a run of messages from one person. */
  first: boolean;
  last: boolean;
  person: Person | null;
  people: Record<string, Person>;
  quoted: RoomMessage | null;
  /** Came in while the screen was open. */
  fresh: boolean;
  /** Kept at the top of the chat. */
  pinned: boolean;
  onLongPress: (m: RoomMessage) => void;
  onQuote: (id: number) => void;
  onVote: ((m: RoomMessage, options: number[]) => void) | null;
  onOpenPlan: (m: RoomMessage) => void;
}

/**
 * One message, drawn for what it is: words, a card, a poll, a plan, a note
 * from the group itself, or Duro answering.
 *
 * Runs sit close together as in chat.tsx: the name on the first, the face
 * and the time on the last. Messages that are held or taken away say so and
 * show nothing of what was in them.
 */
export const MessageRow = memo(function MessageRow(props: RowProps) {
  // Decided once, as it is first drawn: a row that rose in must not be rebuilt a second later.
  const [rises] = useState(props.fresh && props.m.kind !== "system");
  const body = <Row {...props} />;
  return rises ? <Rise distance={10}>{body}</Rise> : body;
});

function Row({ m, me, first, last, person, people, quoted, pinned, onLongPress, onQuote, onVote, onOpenPlan }: RowProps) {
  const c = useTheme();
  const duro = byDuro(m);
  const mine = m.user_id === me && !duro;
  const long = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLongPress(m);
  };

  if (m.kind === "system") {
    // "Kofi pinned a message" goes to the message.
    const about = m.meta.message;
    return (
      <Text
        variant="caption1"
        tone="tertiary"
        center
        onPress={about ? () => onQuote(about) : undefined}
        accessibilityRole={about ? "button" : undefined}
        style={{ marginVertical: space.sm, marginHorizontal: space.xl }}
      >
        {m.body}
      </Text>
    );
  }

  if (m.kind === "duro" && m.status === "pending" && waitingFor(m)) return <TypingBubble status={m.meta.doing || "Thinking"} />;

  const hidden = m.status === "held" || m.status === "removed";
  const from = duro ? "Duro" : (person?.name ?? "Someone who left");
  const quote = quoted ? (
    <Quote
      name={byDuro(quoted) ? "Duro" : quoted.user_id === me ? "You" : (people[quoted.user_id ?? ""]?.name ?? "Someone")}
      text={inBrief(quoted)}
      onTint={mine}
      onPress={() => onQuote(quoted.id)}
      onLongPress={long}
    />
  ) : null;

  let content: React.ReactNode;
  if (hidden || (m.kind === "duro" && m.status === "pending")) {
    // Nothing of a held or removed message is drawn, only that there was one.
    const words =
      m.status === "removed"
        ? // By them, by whoever runs the group, or by our team: it isn't said which, so neither is it here.
          "This message was taken away"
        : m.status === "held"
          ? "Hidden while our team looks at it"
          : "Duro didn't finish answering. Ask again.";
    content = (
      <Bubble mine={false} first={first} last={last} onLongPress={m.status === "pending" ? undefined : long} label={`${from}. ${words}`} faded>
        <Text variant="subheadline" tone="tertiary" style={{ fontStyle: "italic" }}>
          {words}
        </Text>
      </Bubble>
    );
  } else if (m.kind === "poll") {
    content = <PollCard m={m} me={me} people={people} onVote={onVote ? (options) => onVote(m, options) : null} onLongPress={long} />;
  } else if (m.kind === "plan" && m.meta.plan) {
    const card = (
      <GroupPlanCard
        plan={m.meta.plan}
        chosen={Boolean(m.meta.chosen)}
        votes={m.meta.votes}
        me={me}
        people={people}
        onOpen={() => onOpenPlan(m)}
        onAnswer={onVote ? (option) => onVote(m, option === null ? [] : [option]) : null}
        onLongPress={long}
      />
    );
    // What Duro says with a plan it made ("about GHS 600 each; say if you'd like to start later") goes over it.
    content = m.body ? (
      <View style={{ gap: 3, alignSelf: "stretch", alignItems: "flex-start" }}>
        <Bubble mine={false} first={first} last={false} onLongPress={long} label={`${from}, ${clock(m.created_at)}. ${m.body}`}>
          <ChatText text={m.body} tone="label" />
        </Bubble>
        {card}
      </View>
    ) : (
      card
    );
  } else {
    // What somebody sent is the message itself, with or without words over it. What Duro names is a row under its answer.
    const sent = m.kind === "text" ? m.meta.cards?.[0] : undefined;
    const bubble =
      m.body || quote || !sent ? (
        <Bubble mine={mine} first={first} last={last && !sent} onLongPress={long} label={`${mine ? "You" : from}, ${clock(m.created_at)}. ${inBrief(m)}`}>
          {quote}
          {m.kind === "duro" ? (
            <ChatText text={m.body} tone={mine ? "onTint" : "label"} />
          ) : m.body ? (
            <Said text={m.body} tone={mine ? "onTint" : "label"} onLongPress={long} />
          ) : null}
        </Bubble>
      ) : null;
    content = sent ? (
      <View style={{ gap: 3, alignItems: mine ? "flex-end" : "flex-start" }}>
        {bubble}
        <SentCard card={sent} onLongPress={long} />
      </View>
    ) : (
      bubble
    );
  }

  const cards = !hidden && m.kind !== "text" && m.meta.cards?.length ? m.meta.cards : null;
  const list = !hidden && m.kind !== "text" ? m.meta.list : undefined;
  const wide = m.kind === "poll" || (m.kind === "plan" && m.meta.plan) ? undefined : "82%";

  return (
    <View style={{ marginBottom: last ? space.md : 3 }}>
      {first && !mine ? (
        <Text variant="caption1" weight="700" tone="secondary" numberOfLines={1} style={{ marginLeft: FACE + space.sm + space.xs, marginBottom: 3 }}>
          {from}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: mine ? "flex-end" : "flex-start", alignItems: "flex-end", gap: space.sm }}>
        {mine ? null : last ? duro ? <DurobotOrb size={FACE} /> : <Face person={person} size={FACE} /> : <View style={{ width: FACE }} />}
        <View style={{ flexShrink: 1, maxWidth: wide, width: wide ? undefined : "100%", alignItems: mine ? "flex-end" : "flex-start" }}>{content}</View>
      </View>
      {cards ? <ChatCards cards={cards} inset={mine ? 0 : FACE + space.sm} /> : null}
      {list ? list.open ? <EventsList list={list} whole={false} /> : <SeeAll list={list} inset={FACE + space.sm} /> : null}
      {last || pinned ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginTop: 3, marginLeft: mine ? 0 : FACE + space.sm + space.xs, alignSelf: mine ? "flex-end" : "flex-start" }}>
          {pinned ? <Symbol name="pin.fill" size={9} color={c.textTertiary} /> : null}
          <Text variant="caption2" tone="tertiary">
            {clock(m.created_at)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The rounded surface under words, tapering towards whoever said them on the last of a run. */
function Bubble({
  mine,
  first,
  last,
  faded,
  onLongPress,
  label,
  children,
}: {
  mine: boolean;
  first: boolean;
  last: boolean;
  faded?: boolean;
  onLongPress?: () => void;
  /** Who said it, when, and what, for VoiceOver. */
  label?: string;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={LONG_PRESS}
      accessibilityLabel={label}
      accessibilityHint={onLongPress ? "Hold for what you can do with it" : undefined}
      accessibilityActions={onLongPress ? [{ name: "longpress", label: "Message options" }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "longpress") onLongPress?.();
      }}
      style={({ pressed }) => ({
        flexShrink: 1,
        backgroundColor: mine ? c.accent : c.backgroundElement,
        borderWidth: mine ? 0 : HAIRLINE,
        borderColor: c.border,
        borderStyle: faded ? "dashed" : "solid",
        borderTopLeftRadius: !mine && !first ? TIGHT : R,
        borderBottomLeftRadius: mine ? R : TIGHT,
        borderTopRightRadius: mine && !first ? TIGHT : R,
        borderBottomRightRadius: mine ? TIGHT : R,
        paddingHorizontal: space.md + 2,
        paddingVertical: space.sm + 2,
        opacity: pressed && onLongPress ? 0.85 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

/** Said on this phone and not saved yet: fainter on its way, and what to do when it did not go. */
export const OutgoingRow = memo(function OutgoingRow({
  out,
  quoted,
  people,
  me,
  onRetry,
  onEdit,
  onDelete,
}: {
  out: Outgoing;
  quoted: RoomMessage | null;
  people: Record<string, Person>;
  me: string;
  onRetry: (clientId: string) => void;
  onEdit: (out: Outgoing) => void;
  onDelete: (clientId: string) => void;
}) {
  const c = useTheme();
  const failed = out.failed;
  // Words the server will not carry: sending them again would only be refused again.
  const refused = failed?.reason === "words";
  const [rises] = useState(() => Date.now() - Date.parse(out.at) < 1000);
  const body = (
    <View style={{ alignItems: "flex-end", marginBottom: space.md }}>
      <View style={{ maxWidth: "82%", opacity: failed ? 0.75 : 0.6 }}>
        <Bubble mine first last onLongPress={undefined}>
          {quoted ? (
            <Quote
              name={byDuro(quoted) ? "Duro" : quoted.user_id === me ? "You" : (people[quoted.user_id ?? ""]?.name ?? "Someone")}
              text={inBrief(quoted)}
              onTint
            />
          ) : null}
          <Said text={out.body} tone="onTint" onLongPress={() => undefined} />
        </Bubble>
      </View>
      {failed ? (
        <View style={{ marginTop: 4, alignItems: "flex-end", maxWidth: "90%" }}>
          <Text variant="caption1" style={{ color: c.danger, textAlign: "right" }}>
            {refused ? failed.message : `Not sent. ${failed.message}`}
          </Text>
          <View style={{ flexDirection: "row", gap: space.lg, marginTop: 2 }}>
            <Small label={refused ? "Edit" : "Try again"} onPress={() => (refused ? onEdit(out) : onRetry(out.client_id))} />
            <Small label="Delete" onPress={() => onDelete(out.client_id)} />
          </View>
        </View>
      ) : null}
    </View>
  );
  return rises ? <Rise distance={10}>{body}</Rise> : body;
});

function Small({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 4 })}>
      <Text variant="footnote" weight="700" tone="tint">
        {label}
      </Text>
    </Pressable>
  );
}

/** Where new messages started, the last time this person looked. */
export function NewHere() {
  const c = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginVertical: space.sm }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.accentSoft }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.sm, height: 24, borderRadius: radius.pill, backgroundColor: c.accentSoft }}>
        <Symbol name="arrow.down" size={11} color={c.accent} weight="semibold" />
        <Text variant="caption1" weight="700" tone="tint">
          New
        </Text>
      </View>
      <View style={{ flex: 1, height: 1, backgroundColor: c.accentSoft }} />
    </View>
  );
}

/** Whose words these are, for the bar over the composer while answering. */
export const whoSaid = (m: RoomMessage, me: string, people: Record<string, Person>) =>
  byDuro(m) ? "Duro" : m.user_id === me ? "yourself" : firstName(people[m.user_id ?? ""]?.name ?? "Someone");
