import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../../../src/components/Text";
import { Symbol } from "../../../src/components/Symbol";
import { Button } from "../../../src/components/Button";
import { Toast } from "../../../src/components/Toast";
import { AiConsentSheet } from "../../../src/components/AiConsentSheet";
import { DayDivider } from "../../../src/components/chat/Typing";
import { PinnedBar, Wash } from "../../../src/components/chat/PinnedBar";
import { GroupMark } from "../../../src/components/groups/Face";
import { MessageRow, NewHere, OutgoingRow, sameRun, whoSaid } from "../../../src/components/groups/MessageRow";
import { NoGroup } from "../../../src/components/groups/NoGroup";
import { GroupComposer } from "../../../src/components/groups/GroupComposer";
import { PollSheet } from "../../../src/components/groups/PollSheet";
import { PickPlanSheet } from "../../../src/components/groups/PickPlanSheet";
import { GroupPlanSheet } from "../../../src/components/groups/GroupPlanSheet";
import { homeBackOption } from "../../../src/components/HomeBack";
import { FestivePattern } from "../../../src/components/season/Christmas";
import { GUTTER, HAIRLINE, space } from "../../../src/theme";
import { useTheme } from "../../../src/lib/useTheme";
import { useSeason } from "../../../src/lib/season";
import { chooseAction } from "../../../src/lib/pop";
import { copyText } from "../../../src/lib/clipboard";
import { getAiConsent, setAiConsent } from "../../../src/lib/aiConsent";
import { shareLink } from "../../../src/lib/share";
import { readingGroup } from "../../../src/lib/push";
import {
  ASKS_DURO,
  byDuro,
  changeRoom,
  closePoll,
  dayWords,
  firstName,
  inviteText,
  peopleCount,
  reportMessage,
  runsIt,
  settleOn,
  type RoomMessage,
} from "../../../src/lib/rooms";
import {
  addMessage,
  blockPerson,
  forgetUnsent,
  holdMessage,
  inBrief,
  justArrived,
  loadOlder,
  markRead,
  pinMessage,
  reachBack,
  removeMessage,
  rereadDetails,
  sendAgain,
  sendMessage,
  useRoom,
  vote,
  type Outgoing,
} from "../../../src/lib/roomLive";
import { plainText } from "../../../src/components/chat/ChatText";

type Item = { key: string; kind: "message"; m: RoomMessage; i: number } | { key: string; kind: "out"; out: Outgoing };

const REASONS = ["Threats or abuse", "Hate or discrimination", "Sexual content", "Spam or a scam", "Something else"];

const dayOf = (iso: string) => new Date(iso).toDateString();

/**
 * A group's conversation (groups, 26 Dec 2026): words, places, polls and
 * plans, with Duro in it when somebody writes @Duro.
 *
 * The list is upside down, newest at index 0, so opening it lands on the
 * last thing said without scrolling there, and older messages load above
 * without moving what is being read.
 */
export default function GroupChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { season } = useSeason();
  const room = useRoom(id);
  const { details, messages, outbox, known, status } = room;
  const me = details?.me.id ?? "";

  const list = useRef<FlatList<Item>>(null);
  const composer = useRef<TextInput | null>(null);
  const [draft, setDraft] = useState("");
  const [replying, setReplying] = useState<RoomMessage | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [poll, setPoll] = useState(false);
  const [picking, setPicking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  const [missedBelow, setMissedBelow] = useState(0);
  const atBottom = useRef(true);
  const focused = useRef(false);
  const doneWithToast = useCallback(() => setToast(null), []);

  /* ── what is unread, held from the moment it opened ───────────────── */

  const [newFrom, setNewFrom] = useState<number | null>(null);
  const measured = useRef(false);
  useEffect(() => {
    if (measured.current || status !== "ready" || !details) return;
    measured.current = true;
    const first = messages.find((m) => m.id > details.me.read && m.user_id !== details.me.id && m.kind !== "system" && m.status !== "removed");
    // A mark above everything would only say "new" about all of it.
    if (first && messages[0]?.id !== first.id) setNewFrom(first.id);
  }, [status, details, messages]);

  /* ── read marks, and quiet notifications while it is open ─────────── */

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      readingGroup(id);
      // Scrolled up, whatever came in below has not been read yet.
      if (atBottom.current) markRead(id);
      return () => {
        focused.current = false;
        readingGroup(null);
        if (atBottom.current) markRead(id, { now: true });
      };
    }, [id])
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (!focused.current) return;
      readingGroup(s === "active" ? id : null);
      if (s === "active" && atBottom.current) markRead(id);
    });
    return () => sub.remove();
  }, [id]);
  const newest = messages[messages.length - 1]?.id ?? 0;
  const lastSeen = useRef(0);
  useEffect(() => {
    if (!newest) return;
    if (focused.current && atBottom.current) markRead(id);
    const seen = lastSeen.current;
    lastSeen.current = newest;
    if (seen && !atBottom.current) setMissedBelow((n) => n + messages.filter((m) => m.id > seen && m.user_id !== me && m.kind !== "system").length);
  }, [newest, id, me, messages]);

  /* ── the rows ─────────────────────────────────────────────────────── */

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const items = useMemo<Item[]>(
    () => [
      ...outbox.map((out): Item => ({ key: `c:${out.client_id}`, kind: "out", out })).reverse(),
      // Keyed by what this phone called it, so a sent message keeps its row when the server's copy lands.
      ...messages.map((m, i): Item => ({ key: m.client_id && m.user_id === me ? `c:${m.client_id}` : `m:${m.id}`, kind: "message", m, i })).reverse(),
    ],
    [messages, outbox, me]
  );

  /*
   * A jump to a message is aimed twice. The rows on the way are only measured
   * as they are drawn, so a far one lands near it, and the second look puts it
   * in the middle. Not once they have moved the list themselves.
   */
  const latest = useRef(items);
  latest.current = items;
  const second = useRef<ReturnType<typeof setTimeout> | null>(null);
  const letGo = useCallback(() => {
    if (second.current) clearTimeout(second.current);
    second.current = null;
  }, []);
  useEffect(() => letGo, [letGo]);

  const toBottom = useCallback(
    (animated = true) => {
      letGo();
      list.current?.scrollToOffset({ offset: 0, animated });
      setMissedBelow(0);
    },
    [letGo]
  );

  /** Once what was just sent has its place in the list: scrolled any sooner, it lands above what it added. */
  const landed = useCallback(() => void setTimeout(() => toBottom(), 60), [toBottom]);

  // Going to one message, a quoted or a pinned one. Whatever is older than what is held is read in first.
  const [goingTo, setGoingTo] = useState<number | null>(null);
  const [lit, setLit] = useState<{ id: number; at: number } | null>(null);
  const goTo = useCallback(
    (messageId: number) => {
      setGoingTo(messageId);
      void reachBack(id, messageId).then((why) => {
        if (!why) return;
        setGoingTo((g) => (g === messageId ? null : g));
        setToast(why);
      });
    },
    [id]
  );
  useEffect(() => {
    if (goingTo === null) return;
    const index = items.findIndex((x) => x.kind === "message" && x.m.id === goingTo);
    if (index < 0) return;
    setGoingTo(null);
    setLit({ id: goingTo, at: Date.now() });
    list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    letGo();
    second.current = setTimeout(() => {
      const now = latest.current.findIndex((x) => x.kind === "message" && x.m.id === goingTo);
      if (now >= 0) list.current?.scrollToIndex({ index: now, animated: true, viewPosition: 0.5 });
    }, 1000);
  }, [goingTo, items, letGo]);

  /* ── what is pinned ───────────────────────────────────────────────── */

  // As the message is now, where it is held: it may have changed since the pins were read.
  const pins = useMemo(() => (details?.pins ?? []).map((p) => byId.get(p.message.id) ?? p.message).filter((m) => m.status === "visible"), [details?.pins, byId]);
  const pin = useCallback(
    (m: RoomMessage, on: boolean) =>
      void pinMessage(id, m, on).then((r) => {
        if (!r.ok) setToast(r.message);
      }),
    [id]
  );

  /* ── what can be done with a message ──────────────────────────────── */

  const canWrite = Boolean(details && !details.room.archived && details.room.paid);
  const canRun = runsIt(details?.me.role);

  const reply = useCallback((m: RoomMessage) => {
    setReplying(m);
    setTimeout(() => composer.current?.focus(), 80);
  }, []);

  const report = useCallback(
    (m: RoomMessage) =>
      chooseAction({
        title: "What's wrong with it?",
        message: "The Duro! team looks at every report within a day.",
        actions: REASONS.map((reason) => ({
          text: reason,
          onPress: () => {
            setToast("Sending your report…");
            void (async () => {
              const r = await reportMessage(id, m.id, reason);
              setToast(r.message);
              if (!r.ok) return;
              if (r.hidden) holdMessage(id, m.id);
              const author = byDuro(m) ? null : m.user_id;
              if (!author) return;
              const name = firstName(known[author]?.name ?? "them");
              chooseAction({
                title: `Block ${name} too?`,
                message: "You won't see what they write in any group, or their reviews. They aren't told.",
                who: known[author],
                cancel: "Not now",
                actions: [
                  {
                    text: `Block ${name}`,
                    destructive: true,
                    onPress: () => void blockPerson(id, author, true).then((b) => setToast(b.ok ? `${name} is blocked. You can undo it in the group's details.` : b.message)),
                  },
                ],
              });
            })();
          },
        })),
      }),
    [id, known]
  );

  const menu = useCallback(
    (m: RoomMessage) => {
      const mine = m.user_id === me && !byDuro(m);
      const visible = m.status === "visible";
      const text = plainText(m.body).trim();
      const actions = [
        ...(visible && canWrite ? [{ text: "Reply", icon: "arrowshape.turn.up.left.fill" as const, onPress: () => reply(m) }] : []),
        ...(visible && text
          ? [
              {
                text: "Copy",
                icon: "doc.on.doc" as const,
                onPress: () => {
                  setToast(copyText(text) ? "Copied" : "That didn't copy.");
                },
              },
            ]
          : []),
        ...(visible && canWrite
          ? [
              pins.some((p) => p.id === m.id)
                ? { text: "Unpin", icon: "pin.slash.fill" as const, onPress: () => pin(m, false) }
                : { text: "Pin", icon: "pin.fill" as const, onPress: () => pin(m, true) },
            ]
          : []),
        ...(visible && m.kind === "poll" && !m.meta.closed && canWrite && (mine || canRun)
          ? [
              {
                text: "Close the poll",
                sub: "Nobody can vote after this",
                icon: "lock.fill" as const,
                onPress: () =>
                  void closePoll(id, m.id).then((r) => {
                    if (r.ok) addMessage(id, r.message);
                    else setToast(r.message);
                  }),
              },
            ]
          : []),
        ...(visible && m.kind === "plan" && m.meta.plan && canWrite && canRun
          ? [
              {
                text: m.meta.chosen ? "Un-settle this plan" : "Settle on this plan",
                icon: m.meta.chosen ? ("arrow.uturn.backward" as const) : ("checkmark.circle.fill" as const),
                onPress: () =>
                  void settleOn(id, m.meta.plan!.id, !m.meta.chosen).then((r) => {
                    if (!r.ok) return setToast(r.message);
                    addMessage(id, r.message);
                    void rereadDetails(id);
                  }),
              },
            ]
          : []),
        ...(!mine && m.status !== "removed" ? [{ text: "Report", icon: "flag.fill" as const, onPress: () => report(m) }] : []),
        ...(m.status !== "removed" && (mine || canRun)
          ? [
              {
                text: mine ? "Take it back" : "Take it away",
                icon: "trash" as const,
                destructive: true,
                onPress: () =>
                  void removeMessage(id, m.id).then((r) => {
                    if (!r.ok) setToast(r.message);
                  }),
              },
            ]
          : []),
      ];
      if (!actions.length) return;
      // From under the finger that held it, with the words it is about.
      chooseAction({ title: mine ? "Your message" : byDuro(m) ? "Duro" : (known[m.user_id ?? ""]?.name ?? "Message"), message: visible ? inBrief(m) : undefined, from: "touch", actions });
    },
    [canRun, canWrite, id, known, me, pin, pins, reply, report]
  );

  const onVote = useCallback(
    (m: RoomMessage, options: number[]) => {
      void vote(id, m, options).then((r) => {
        if (!r.ok) setToast(r.message);
      });
    },
    [id]
  );

  const openPlan = useCallback(
    (m: RoomMessage) => {
      if (m.meta.plan) router.push({ pathname: "/group/[id]/plan", params: { id, plan: m.meta.plan.id, message: String(m.id) } });
    },
    [id]
  );

  /* ── sending ──────────────────────────────────────────────────────── */

  const reallySend = useCallback(
    (text: string) => {
      sendMessage(id, text, replying?.id ?? null);
      setDraft("");
      setReplying(null);
      setNewFrom(null);
      landed();
    },
    [id, replying, landed]
  );

  const send = useCallback(
    async (text: string) => {
      // @Duro sends the group's words to Anthropic, so the first one asks (App Store 5.1.2(i)).
      if (ASKS_DURO.test(text) && (await getAiConsent()) !== "granted") return setAsking(text);
      reallySend(text);
    },
    [reallySend]
  );

  /* ── while there is nothing to show ───────────────────────────────── */

  const title = details?.room.name ?? "";
  const header = (
    <Stack.Screen
      options={{
        ...homeBackOption(),
        headerTitle: () => (details ? <GroupTitle id={id} name={title} sub={subtitle(details.people.length, details.room.event_date, details.room.archived)} /> : null),
        headerRight: details
          ? () => (
              <Pressable
                onPress={() => router.push({ pathname: "/group/[id]/about", params: { id } })}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Group details"
              >
                <Symbol name="info.circle" size={22} color={c.accent} />
              </Pressable>
            )
          : undefined,
      }}
    />
  );

  if (status !== "ready" || !details) {
    return (
      <>
        {header}
        <NoGroup id={id} status={status} why={room.why} />
      </>
    );
  }

  const people = known;
  const inviteLink = details.room.link;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 44}>
      {header}
      {season === "christmas" ? <FestivePattern /> : null}
      <PinnedBar
        pins={pins.map((m) => ({ key: String(m.id), who: byDuro(m) ? "Duro" : m.user_id === me ? "You" : firstName(known[m.user_id ?? ""]?.name ?? "Someone"), text: inBrief(m) }))}
        onOpen={(key) => goTo(Number(key))}
        onHold={(key) => {
          const m = pins.find((p) => String(p.id) === key);
          if (m) menu(m);
        }}
      />
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        inverted
        data={items}
        keyExtractor={(x) => x.key}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: space.md, paddingBottom: space.lg }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        // Something new while reading further up must not move what is being read.
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
        onEndReachedThreshold={0.6}
        onEndReached={() => void loadOlder(id)}
        scrollEventThrottle={64}
        onScrollBeginDrag={letGo}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const bottom = y < 90;
          if (bottom && !atBottom.current) {
            setMissedBelow(0);
            if (focused.current) markRead(id);
          }
          atBottom.current = bottom;
          setAway(y > 360);
        }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          list.current?.scrollToOffset({ offset: averageItemLength * index, animated: true });
          setTimeout(() => list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 }), 420);
        }}
        renderItem={({ item }) => {
          if (item.kind === "out") {
            return (
              <OutgoingRow
                out={item.out}
                quoted={item.out.reply_to ? (byId.get(item.out.reply_to) ?? null) : null}
                people={people}
                me={me}
                onRetry={(clientId) => sendAgain(id, clientId)}
                onEdit={(out) => {
                  forgetUnsent(id, out.client_id);
                  setDraft((d) => (d.trim() ? d : out.body));
                  setTimeout(() => composer.current?.focus(), 80);
                }}
                onDelete={(clientId) => forgetUnsent(id, clientId)}
              />
            );
          }
          const { m, i } = item;
          const before = messages[i - 1];
          const after = messages[i + 1];
          const newDay = !before || dayOf(before.created_at) !== dayOf(m.created_at);
          const isNew = m.id === newFrom;
          return (
            <View>
              {lit?.id === m.id ? <Wash at={lit.at} /> : null}
              {newDay ? <DayDivider iso={m.created_at} /> : null}
              {isNew ? <NewHere /> : null}
              <MessageRow
                m={m}
                me={me}
                first={newDay || isNew || !sameRun(before, m)}
                last={!sameRun(m, after) || (after ? after.id === newFrom : false)}
                person={m.user_id ? (people[m.user_id] ?? null) : null}
                people={people}
                quoted={m.reply_to ? (byId.get(m.reply_to) ?? null) : null}
                fresh={justArrived(id, m.id)}
                pinned={pins.some((p) => p.id === m.id)}
                onLongPress={menu}
                onQuote={goTo}
                onVote={canWrite ? onVote : null}
                onOpenPlan={openPlan}
              />
            </View>
          );
        }}
        ListFooterComponent={
          <View style={{ paddingVertical: space.lg, gap: space.md }}>
            {room.loadingMore ? <ActivityIndicator color={c.textSecondary} /> : null}
            {!room.more && !room.loadingMore ? (
              <Beginning
                id={id}
                name={title}
                alone={details.people.length < 2}
                open={canWrite}
                onInvite={canWrite && inviteLink ? () => void shareLink(inviteText(title), inviteLink) : null}
              />
            ) : null}
          </View>
        }
      />

      {away ? (
        <View pointerEvents="box-none" style={{ alignItems: "center", marginTop: -54, marginBottom: space.sm + 2 }}>
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              toBottom();
            }}
            accessibilityRole="button"
            accessibilityLabel={missedBelow ? `${missedBelow} new messages below` : "Go to the latest message"}
            style={({ pressed }) => ({
              minWidth: 40,
              height: 40,
              borderRadius: 20,
              paddingHorizontal: missedBelow ? space.md : 0,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.backgroundElement,
              borderWidth: HAIRLINE,
              borderColor: c.border,
              shadowColor: "#000",
              shadowOpacity: 0.12,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Symbol name="arrow.down" size={16} color={missedBelow ? c.accent : c.text} />
            {missedBelow ? (
              <Text variant="footnote" weight="700" tone="tint">
                {`${missedBelow} new`}
              </Text>
            ) : null}
          </Pressable>
        </View>
      ) : null}

      {canWrite ? (
        <GroupComposer
          inputRef={composer}
          draft={draft}
          onDraft={setDraft}
          onSend={(text) => void send(text)}
          replying={replying}
          replyName={replying ? whoSaid(replying, me, people) : ""}
          onCancelReply={() => setReplying(null)}
          questions={details.questions}
          onPlan={() => setPicking(true)}
          onPoll={() => setPoll(true)}
          onAskPlan={() => {
            const day = details.room.event_date;
            setDraft((d) => (d.trim() ? d : day ? `@Duro plan our outing on ${dayWords(day)} ` : "@Duro plan us a night out "));
            setTimeout(() => composer.current?.focus(), 200);
          }}
        />
      ) : (
        <Closed
          archived={details.room.archived}
          canRun={canRun}
          onPay={() => setPaying(true)}
          onBringBack={() =>
            void changeRoom(id, { action: "unarchive" }).then((r) => {
              if (!r.ok) setToast(r.message);
              void rereadDetails(id);
            })
          }
        />
      )}

      <PollSheet visible={poll} room={id} onClose={() => setPoll(false)} onSent={landed} />
      <PickPlanSheet visible={picking} room={id} onClose={() => setPicking(false)} onSent={landed} />
      <GroupPlanSheet
        visible={paying}
        room={{ id, name: title }}
        onClose={() => setPaying(false)}
        onReady={() => {
          setPaying(false);
          setToast("Thank you. Everyone can write again.");
        }}
      />
      <AiConsentSheet
        purpose={asking !== null ? "group" : null}
        onAnswer={(allowed) => {
          const text = asking;
          setAsking(null);
          if (!allowed || !text) return setToast("Kept in the box. Take @Duro out to send it to just the group.");
          void setAiConsent("granted");
          reallySend(text);
        }}
      />
      <Toast message={toast} onDone={doneWithToast} />
    </KeyboardAvoidingView>
  );
}

const subtitle = (people: number, day: string | null, archived: boolean) => [peopleCount(people), day ? dayWords(day) : null, archived ? "archived" : null].filter(Boolean).join(" · ");

/** The header: which group, and who is in it. Tapping it opens the details. */
function GroupTitle({ id, name, sub }: { id: string; name: string; sub: string }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/group/[id]/about", params: { id } })}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${sub}. Group details`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.sm, maxWidth: 240, opacity: pressed ? 0.7 : 1 })}
    >
      <GroupMark id={id} name={name} size={32} />
      <View style={{ flexShrink: 1 }}>
        <Text variant="headline" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption1" tone="secondary" numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

/** The top of the conversation: what this is, and who is missing from it. */
function Beginning({ id, name, alone, open, onInvite }: { id: string; name: string; alone: boolean; open: boolean; onInvite: (() => void) | null }) {
  return (
    <View style={{ alignItems: "center", gap: space.sm, paddingBottom: space.md }}>
      <GroupMark id={id} name={name} size={64} />
      <Text variant="title3" center>
        {name}
      </Text>
      <Text variant="footnote" tone="secondary" center style={{ maxWidth: 280 }}>
        {!open
          ? "This is the start of the conversation."
          : alone
            ? "It's just you so far. Send your friends the link; they join free."
            : "This is the start of the conversation. Write @Duro and it answers everybody."}
      </Text>
      {alone && onInvite ? <Button title="Invite friends" size="medium" icon="square.and.arrow.up" style={{ alignSelf: "center", marginTop: space.xs }} onPress={onInvite} /> : null}
    </View>
  );
}

/** Where the composer goes when nobody can write: why, and what puts it right. */
function Closed({ archived, canRun, onPay, onBringBack }: { archived: boolean; canRun: boolean; onPay: () => void; onBringBack: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: space.md, paddingBottom: insets.bottom + space.md, gap: space.md, borderTopWidth: HAIRLINE, borderTopColor: c.border, backgroundColor: c.background }}>
      <Text variant="subheadline" tone="secondary" center>
        {archived
          ? "This group is archived. Everything in it is still here to read."
          : "Nobody is paying for this group just now, so it's read only. One person's group plan opens it for everyone."}
      </Text>
      {archived ? (
        canRun ? (
          <Button title="Bring it back" size="medium" kind="gray" onPress={onBringBack} style={{ alignSelf: "center" }} />
        ) : null
      ) : (
        <Button title="Pay for it" size="medium" onPress={onPay} style={{ alignSelf: "center" }} />
      )}
    </View>
  );
}
