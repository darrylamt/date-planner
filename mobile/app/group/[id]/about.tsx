import { useCallback, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../../../src/components/Text";
import { Symbol } from "../../../src/components/Symbol";
import { Button } from "../../../src/components/Button";
import { Group, Row } from "../../../src/components/List";
import { Toast } from "../../../src/components/Toast";
import { Toggle } from "../../../src/components/Toggle";
import { NativeSheet } from "../../../src/components/native/NativeSheet";
import { DayCalendar } from "../../../src/components/plan/DayCalendar";
import { Face, GroupMark } from "../../../src/components/groups/Face";
import { GroupPlanSheet } from "../../../src/components/groups/GroupPlanSheet";
import { NoGroup } from "../../../src/components/groups/NoGroup";
import { homeBackOption } from "../../../src/components/HomeBack";
import { GUTTER, HAIRLINE, space, type as typeScale } from "../../../src/theme";
import { useTheme } from "../../../src/lib/useTheme";
import { useLook } from "../../../src/lib/appearance";
import { chooseAction, spotOf, type PopAction, type Spot } from "../../../src/lib/pop";
import { copyText } from "../../../src/lib/clipboard";
import { shareLink } from "../../../src/lib/share";
import { refreshGroups } from "../../../src/lib/groupList";
import { blockPerson, rereadDetails, useRoom } from "../../../src/lib/roomLive";
import {
  changePerson,
  changeRoom,
  dayWords,
  firstName,
  inviteText,
  runsIt,
  todayIso,
  type Member,
  type Person,
  type Role,
  type RoomAction,
  type SharedPlan,
} from "../../../src/lib/rooms";

const NAME_MAX = 50;
const RANK: Record<Role, number> = { owner: 0, admin: 1, member: 2 };
const ROLE: Record<Role, string | null> = { owner: "Runs the group", admin: "Helps run it", member: null };

/** The one everybody settled on, then what is still to come, soonest first, then what has been. */
function inOrder(plans: SharedPlan[]): SharedPlan[] {
  const today = todayIso();
  const rank = (p: SharedPlan) => (p.plan.date < today ? 2 : p.chosen ? 0 : 1);
  return [...plans].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.plan.date.localeCompare(a.plan.date) : a.plan.date.localeCompare(b.plan.date)));
}

/**
 * A group's details (groups, 26 Dec 2026): who is in it, the link that lets
 * others in, its day, the plans sent to it, and the way out.
 *
 * What somebody may not change they are not shown as a button; the server
 * checks again. Who pays is theirs to say: everybody else sees only whether
 * the group is paid for.
 */
export default function GroupAbout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { details, known, status, why } = useRoom(id);
  const [naming, setNaming] = useState<string | null>(null);
  const [choosingDay, setChoosingDay] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  /** Said here before the server has: a switch that waits for the network feels broken. */
  const [quiet, setQuiet] = useState<boolean | null>(null);
  const [paying, setPaying] = useState<"this" | "mine" | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const doneWithToast = useCallback(() => setToast(null), []);

  const header = <Stack.Screen options={{ title: "", ...homeBackOption() }} />;
  if (!details) {
    return (
      <>
        {header}
        <NoGroup id={id} status={status} why={why} />
      </>
    );
  }

  const { room, me, people, plans, questions, blocked } = details;
  const canRun = runsIt(me.role);
  const owner = me.role === "owner";
  const open = !room.archived && room.paid;
  const full = people.length >= room.size;
  const muted = quiet ?? me.muted;
  const members = [...people].sort((a, b) => RANK[a.role] - RANK[b.role]);
  // Blocked, and not in it any more: still somebody to unblock.
  const blockedElsewhere = blocked.filter((b) => !people.some((p) => p.id === b)).flatMap((b) => known[b] ?? []);

  /** One change, and then the group as it now is. Everybody else hears of it from the note it leaves. */
  async function change(action: RoomAction, said?: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    const r = await changeRoom(id, action);
    setBusy(false);
    if (!r.ok) {
      setToast(r.message);
      return false;
    }
    void rereadDetails(id);
    void refreshGroups({ force: true });
    if (said) setToast(said);
    return true;
  }

  const ask = (title: string, message: string, text: string, onPress: () => void, look: Partial<PopAction> & { who?: Person } = {}) => {
    const { who, ...rest } = look;
    chooseAction({ title, message, who, actions: [{ text, destructive: true, onPress, ...rest }] });
  };

  async function saveName() {
    const name = (naming ?? "").trim();
    setNaming(null);
    if (name && name !== room.name) await change({ action: "rename", name });
  }

  async function mute(on: boolean) {
    setQuiet(on);
    const r = await changeRoom(id, { action: "mute", on });
    if (!r.ok) setToast(r.message);
    else await rereadDetails(id);
    setQuiet(null);
    void refreshGroups({ force: true });
  }

  async function person(action: "remove" | "admin" | "member" | "owner", who: Person, said: string) {
    if (busy) return;
    setBusy(true);
    const r = await changePerson(id, action, who.id);
    setBusy(false);
    setToast(r.ok ? said : r.message);
    void rereadDetails(id);
    void refreshGroups({ force: true });
  }

  async function block(who: Person, on: boolean) {
    const r = await blockPerson(id, who.id, on);
    setToast(!r.ok ? r.message : on ? `${firstName(who.name)} is blocked.` : `You can see what ${firstName(who.name)} writes again.`);
  }

  /** What this person may do about that one, from the three dots by their name. */
  function about(p: Member, from: Spot | null) {
    const name = firstName(p.name);
    const isBlocked = blocked.includes(p.id);
    chooseAction({
      title: p.name,
      message: ROLE[p.role] ?? "In the group",
      who: p,
      from,
      actions: [
        ...(owner && p.role === "member"
          ? [{ text: "Let them help run it", sub: "Settle plans, remove people", icon: "star.fill" as const, onPress: () => void person("admin", p, `${name} can help run the group now.`) }]
          : []),
        ...(owner && p.role === "admin"
          ? [{ text: "Stop them helping", sub: "They stay in the group", icon: "person.fill" as const, onPress: () => void person("member", p, `${name} is a member again.`) }]
          : []),
        ...(owner
          ? [
              {
                text: "Hand them the group",
                sub: "They run it instead of you",
                icon: "crown.fill" as const,
                onPress: () =>
                  ask(`Hand the group to ${name}?`, "They run it from then on. You can still help run it.", `Hand it to ${name}`, () => void person("owner", p, `${name} runs the group now.`), { who: p, destructive: false }),
              },
            ]
          : []),
        isBlocked
          ? { text: `Unblock ${name}`, sub: "See what they write again", icon: "hand.raised.fill" as const, onPress: () => void block(p, false) }
          : {
              text: `Block ${name}`,
              sub: "You stop seeing what they write",
              icon: "hand.raised.fill" as const,
              destructive: true,
              onPress: () => ask(`Block ${name}?`, "You won't see what they write in any group, or their reviews. They aren't told.", `Block ${name}`, () => void block(p, true), { who: p }),
            },
        ...(canRun && p.role !== "owner" && (owner || p.role === "member")
          ? [
              {
                text: "Remove from the group",
                icon: "person.crop.circle.badge.xmark" as const,
                destructive: true,
                onPress: () =>
                  ask(
                    `Remove ${name}?`,
                    "What they wrote stays. The invite link changes, so the old one won't let them back in.",
                    `Remove ${name}`,
                    () => void person("remove", p, `${name} is out of the group, and the link has changed.`),
                    { who: p }
                  ),
              },
            ]
          : []),
      ],
    });
  }

  function leave() {
    const alone = people.length < 2;
    ask(
      alone ? "Leave and delete the group?" : "Leave the group?",
      alone
        ? "You're the only one in it, so everything in it is deleted. This can't be undone."
        : [owner ? "Somebody else will run it." : null, me.pays ? "You pay for it, so it can only be read until somebody else does." : null, "You can come back with the invite link."].filter(Boolean).join(" "),
      alone ? "Leave and delete it" : "Leave",
      () => {
        void (async () => {
          setBusy(true);
          const r = await changeRoom(id, { action: "leave" });
          setBusy(false);
          if (!r.ok) return setToast(r.message);
          void refreshGroups({ force: true });
          router.dismissTo("/");
        })();
      }
    );
  }

  const kind = room.archived ? "Archived" : room.lifespan === "permanent" ? "For good" : room.event_date ? `One outing, ${dayWords(room.event_date)}` : "One outing, no day yet";

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {header}
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: space.sm, paddingHorizontal: GUTTER, paddingTop: space.sm, paddingBottom: space.xl }}>
          <GroupMark id={id} name={room.name} size={84} />
          {naming !== null ? (
            <TextInput
              value={naming}
              onChangeText={(t) => setNaming(t.slice(0, NAME_MAX))}
              onBlur={() => void saveName()}
              onSubmitEditing={() => void saveName()}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              placeholder="What's it called?"
              placeholderTextColor={c.textTertiary}
              accessibilityLabel="The group's name"
              style={{ marginTop: space.xs, alignSelf: "stretch", color: c.text, fontSize: typeScale.title1.fontSize, fontFamily: look.display["700"], textAlign: "center", paddingVertical: 0 }}
            />
          ) : (
            <Pressable
              disabled={!canRun}
              onPress={() => setNaming(room.name)}
              accessibilityRole={canRun ? "button" : "header"}
              accessibilityLabel={canRun ? `${room.name}. Rename the group` : room.name}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.xs + 2, marginTop: space.xs, opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="title1" center style={{ flexShrink: 1 }}>
                {room.name}
              </Text>
              {canRun ? <Symbol name="pencil" size={13} color={c.textTertiary} /> : null}
            </Pressable>
          )}
          <Text variant="subheadline" tone="secondary" center>
            {`${people.length} of ${room.size} people · ${kind}`}
          </Text>
          {open && room.link && !full ? (
            <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
              <Button title="Invite friends" size="medium" icon="square.and.arrow.up" onPress={() => void shareLink(inviteText(room.name), room.link!)} />
              <Button title="Copy link" size="medium" kind="gray" onPress={() => setToast(copyText(room.link!) ? "Link copied" : "That didn't copy.")} />
            </View>
          ) : null}
          {open ? (
            <Text variant="footnote" tone="tertiary" center style={{ marginTop: space.xs }}>
              {full ? "The group is full. Remove somebody to make room." : "Whoever has the link can join, free."}
            </Text>
          ) : null}
        </View>

        {!room.paid && !room.archived ? (
          <Group footer="One person's group plan opens it for everyone. Nobody else pays anything.">
            <Row icon="lock.fill" title="Read only" subtitle="Nobody is paying for this group just now" />
            <Row icon="creditcard" title="Pay for this group" chevron onPress={() => setPaying("this")} />
          </Group>
        ) : null}

        {plans.length ? (
          <Group header="Plans">
            {inOrder(plans).map((p) => (
              <PlanRow key={p.plan.id} p={p} onPress={() => router.push({ pathname: "/group/[id]/plan", params: { id, plan: p.plan.id, message: String(p.message_id) } })} />
            ))}
          </Group>
        ) : null}

        {room.lifespan === "temporary" && !room.archived ? (
          <Group header="The day" footer="It archives itself three days after its day, or after a month with nothing said.">
            <Row
              icon="calendar"
              title={room.event_date ? dayWords(room.event_date) : "No day yet"}
              value={canRun ? (room.event_date ? "Change" : "Set it") : undefined}
              onPress={
                canRun
                  ? () => {
                      setDay(room.event_date);
                      setChoosingDay(true);
                    }
                  : undefined
              }
            />
            {canRun ? (
              <Row
                icon="bookmark"
                title="Keep this group for good"
                onPress={() => ask("Keep it for good?", "It won't archive itself any more. You can still archive it whenever you like.", "Keep it", () => void change({ action: "keep" }, "Kept for good."), { icon: "bookmark.fill", destructive: false })}
              />
            ) : null}
          </Group>
        ) : null}

        <Group header="People">
          {members.map((p) => (
            <PersonRow key={p.id} person={p} you={p.id === me.id} role={ROLE[p.role]} blocked={blocked.includes(p.id)} onPress={p.id === me.id ? undefined : (from) => about(p, from)} />
          ))}
        </Group>

        {blockedElsewhere.length ? (
          <Group header="Blocked">
            {blockedElsewhere.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                you={false}
                role="Not in the group now"
                blocked
                onPress={(from) =>
                  chooseAction({
                    title: p.name,
                    message: "Blocked",
                    who: p,
                    from,
                    actions: [{ text: `Unblock ${firstName(p.name)}`, sub: "See what they write again", icon: "hand.raised.fill", onPress: () => void block(p, false) }],
                  })
                }
              />
            ))}
          </Group>
        ) : null}

        <Group>
          <Row
            icon={muted ? "bell.slash.fill" : "bell.fill"}
            title="Notifications"
            subtitle={muted ? "Quiet. You still see what's new when you open it" : "When somebody writes or shares a plan"}
            trailing={<Toggle value={!muted} onValueChange={(on) => void mute(!on)} accessibilityLabel="Notifications from this group" />}
          />
          {open ? <Row icon="sparkles" title="Questions for Duro" subtitle="Write @Duro in the chat to ask one" value={`${questions.asked} of ${questions.allowance}`} /> : null}
          {me.pays ? <Row icon="creditcard" title="Your group plan" subtitle="You pay for this group. Only you see this" chevron onPress={() => setPaying("mine")} /> : null}
        </Group>

        <Group footer={room.archived ? "An archived group can be read, and doesn't count towards the group plan." : undefined}>
          {canRun && open ? (
            <Row
              icon="link"
              title="Make a new invite link"
              onPress={() => ask("Make a new link?", "The one people have now stops working. Whoever is in the group stays in it.", "Make a new link", () => void change({ action: "new_link" }, "New link made. The old one no longer works."), { icon: "link", destructive: false })}
            />
          ) : null}
          {canRun && !room.archived ? (
            <Row
              icon="archivebox.fill"
              title="Archive the group"
              onPress={() => ask("Archive the group?", "Nobody can write in it, and all of it stays here to read. You can bring it back.", "Archive it", () => void change({ action: "archive" }, "Archived."), { icon: "archivebox.fill", destructive: false })}
            />
          ) : null}
          {canRun && room.archived ? <Row icon="arrow.uturn.backward" title="Bring the group back" onPress={() => void change({ action: "unarchive" }, "The group is back.")} /> : null}
          <Row icon="rectangle.portrait.and.arrow.right" iconColor={c.danger} title="Leave the group" destructive onPress={leave} />
        </Group>
      </ScrollView>

      <NativeSheet visible={choosingDay} onClose={() => setChoosingDay(false)}>
        <View style={{ paddingHorizontal: GUTTER, paddingTop: space.md, paddingBottom: space.lg, gap: space.lg }}>
          <Text variant="title3" center>
            {day ? dayWords(day) : "Which day?"}
          </Text>
          {choosingDay ? <DayCalendar value={day} min={todayIso()} onChange={setDay} /> : null}
          <View style={{ gap: space.sm }}>
            <Button
              title="Save the day"
              disabled={!day || day === room.event_date}
              onPress={() => {
                setChoosingDay(false);
                if (day) void change({ action: "when", event_date: day });
              }}
            />
            {room.event_date ? (
              <Button
                title="Take the day off"
                kind="plain"
                onPress={() => {
                  setChoosingDay(false);
                  void change({ action: "when", event_date: null });
                }}
              />
            ) : null}
          </View>
        </View>
      </NativeSheet>

      <GroupPlanSheet
        visible={paying !== null}
        room={paying === "this" ? { id, name: room.name } : null}
        onClose={() => setPaying(null)}
        onReady={() => {
          const mine = paying === "mine";
          setPaying(null);
          // From "your group plan" the button starts another; the sheet has to be gone before a screen is pushed over it.
          if (mine) setTimeout(() => router.push("/group/new"), 320);
          else setToast("Thank you. Everyone can write again.");
        }}
      />
      <Toast message={toast} onDone={doneWithToast} />
    </View>
  );
}

function Line({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label: string }) {
  const c = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 10, backgroundColor: pressed ? c.backgroundSunken : "transparent" })}
    >
      {children}
    </Pressable>
  );
}

function PersonRow({ person, you, role, blocked, onPress }: { person: Person; you: boolean; role: string | null; blocked: boolean; onPress?: (from: Spot | null) => void }) {
  const c = useTheme();
  // The menu springs from the dots, wherever along the row the finger was.
  const dots = useRef<View>(null);
  const sub = [blocked ? "Blocked" : null, role].filter(Boolean).join(" · ");
  return (
    <Line onPress={onPress ? () => spotOf(dots, onPress) : undefined} label={[you ? `${person.name}, you` : person.name, sub].filter(Boolean).join(", ")}>
      <View style={{ opacity: blocked ? 0.5 : 1 }}>
        <Face person={person} size={40} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body" weight="600" numberOfLines={1}>
          {you ? `${person.name} (you)` : person.name}
        </Text>
        {sub ? (
          <Text variant="footnote" tone="secondary">
            {sub}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <View ref={dots} collapsable={false}>
          <Symbol name="ellipsis" size={16} color={c.textTertiary} />
        </View>
      ) : null}
    </Line>
  );
}

function PlanRow({ p, onPress }: { p: SharedPlan; onPress: () => void }) {
  const c = useTheme();
  const coming = p.votes[0]?.length ?? 0;
  const past = p.plan.date < todayIso();
  const line = [dayWords(p.plan.date), coming ? `${coming} in` : null].filter(Boolean).join(" · ");
  return (
    <Line onPress={onPress} label={`${p.plan.title}, ${line}${p.chosen ? ", settled" : ""}`}>
      <View style={{ width: 46, height: 46, borderRadius: 12, overflow: "hidden", backgroundColor: c.backgroundSunken, borderWidth: HAIRLINE, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: past ? 0.6 : 1 }}>
        {p.plan.image ? <Image source={{ uri: p.plan.image }} style={{ width: 46, height: 46 }} contentFit="cover" /> : <Symbol name="calendar" size={18} color={c.textTertiary} />}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body" weight="600" numberOfLines={1} tone={past ? "secondary" : undefined}>
          {p.plan.title}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {p.chosen ? <Symbol name="checkmark.circle.fill" size={13} color={c.accent} /> : null}
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {p.chosen ? `Settled · ${line}` : line}
          </Text>
        </View>
      </View>
      <Symbol name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />
    </Line>
  );
}
