import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import { Symbol } from "../Symbol";
import { Body, Display } from "../look";
import { GroupMark } from "./Face";
import { GroupPlanSheet } from "./GroupPlanSheet";
import { useLook } from "../../lib/appearance";
import { useAuth } from "../../lib/useAuth";
import { useGroups } from "../../lib/groupList";
import { peopleCount, type ListedRoom } from "../../lib/rooms";

/** "17:05" today, "Yesterday", "Mon" this week, "3 Jan" before that. */
function whenWords(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Groups, on Home (the Outings | Trips | Groups switch): start one, or open
 * one. Starting needs the group plan, which one person pays for; joining
 * somebody else's is free and happens from their link, so the only thing
 * sold here is the start.
 */
export function GroupsHome() {
  const look = useLook();
  const c = look.colors;
  const { session, anonymous } = useAuth();
  const { plan, rooms, loaded, refresh } = useGroups();
  const [selling, setSelling] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  function start() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!session || anonymous) return router.push("/login");
    if (plan?.active && plan.covering < plan.covers) return router.push("/group/new");
    setSelling(true);
  }

  const current = rooms.filter((r) => !r.archived);
  const archived = rooms.filter((r) => r.archived);
  const fg = look.sky ? c.text : look.onPrimary;

  return (
    <View style={{ gap: 18 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start a group. Chat, vote and plan it together. One person pays, everyone else joins free."
        onPress={start}
        style={({ pressed }) => ({
          minHeight: 136,
          borderRadius: 28,
          backgroundColor: look.sky ? look.tile : look.primary,
          borderWidth: look.sky ? 1 : 0,
          borderColor: look.tileEdge,
          padding: 20,
          gap: 18,
          justifyContent: "space-between",
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <Display size={28} weight="700" color={fg}>
            Start a group
          </Display>
          <Symbol name="person.3.fill" size={26} color={look.sky ? look.primary : look.onPrimary} />
        </View>
        <Body size={15} weight="500" color={look.sky ? c.textSecondary : look.onPrimary} style={{ opacity: look.sky ? 1 : 0.85 }}>
          Chat, vote and plan it together. One person pays, everyone else joins free.
        </Body>
      </Pressable>

      {current.length ? (
        <View style={{ borderRadius: 24, borderWidth: 1, borderColor: look.tileEdge, backgroundColor: look.tile, overflow: "hidden" }}>
          {current.map((r, i) => (
            <GroupRow key={r.id} r={r} first={i === 0} />
          ))}
        </View>
      ) : loaded ? (
        <View style={{ gap: 14, paddingVertical: 4 }}>
          <Line icon="bubble.left.and.bubble.right.fill" text="Everyone in one chat, with the places and plans you send in it." />
          <Line icon="sparkles" text="Write @Duro and it answers the whole group, with real prices." />
          <Line icon="checkmark.circle.fill" text="Vote, see who's in, and settle on the plan." />
          <Body size={13} tone="tertiary">
            Been sent a link to a group? Tap it and you&apos;re in, free.
          </Body>
        </View>
      ) : null}

      {archived.length ? (
        <View style={{ gap: 10 }}>
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setShowArchived((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: showArchived }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}
          >
            <Body size={14} weight="600" tone="secondary">
              {`Archived (${archived.length})`}
            </Body>
            <Symbol name={showArchived ? "chevron.up" : "chevron.down"} size={12} color={c.textSecondary} />
          </Pressable>
          {showArchived ? (
            <View style={{ borderRadius: 24, borderWidth: 1, borderColor: look.tileEdge, overflow: "hidden" }}>
              {archived.map((r, i) => (
                <GroupRow key={r.id} r={r} first={i === 0} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <GroupPlanSheet
        visible={selling}
        onClose={() => setSelling(false)}
        onReady={() => {
          setSelling(false);
          // The sheet has to be gone before the next screen is pushed over it.
          setTimeout(() => router.push("/group/new"), 320);
        }}
      />
    </View>
  );
}

function GroupRow({ r, first }: { r: ListedRoom; first: boolean }) {
  const look = useLook();
  const c = look.colors;
  const quiet = r.archived || !r.paid;
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        router.push(`/group/${r.id}`);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${peopleCount(r.people)}${r.unread ? `, ${r.unread} new` : ""}. ${r.last}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: look.tileEdge,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ opacity: quiet ? 0.55 : 1 }}>
        <GroupMark id={r.id} name={r.name} size={50} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Body size={16} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>
            {r.name}
          </Body>
          {r.muted ? <Symbol name="bell.slash.fill" size={12} color={c.textTertiary} /> : null}
          <View style={{ flex: 1 }} />
          <Body size={12} tone="tertiary">
            {whenWords(r.at)}
          </Body>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Body size={14} weight={r.unread ? "600" : "400"} tone={r.unread ? "primary" : "secondary"} numberOfLines={1} style={{ flex: 1 }}>
            {r.last || "Nothing said yet"}
          </Body>
          {quiet && !r.archived ? (
            <Body size={12} weight="600" tone="tertiary">
              Read only
            </Body>
          ) : null}
          {r.unread ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: r.muted ? c.textTertiary : look.colors.accent }}>
              <Body size={12} weight="700" color={r.muted ? c.background : c.textOnBrand}>
                {r.unread > 99 ? "99+" : r.unread}
              </Body>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function Line({ icon, text }: { icon: "bubble.left.and.bubble.right.fill" | "sparkles" | "checkmark.circle.fill"; text: string }) {
  const look = useLook();
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: look.tile, alignItems: "center", justifyContent: "center" }}>
        <Symbol name={icon} size={16} color={look.colors.accent} />
      </View>
      <Body size={15} style={{ flex: 1 }}>
        {text}
      </Body>
    </View>
  );
}
