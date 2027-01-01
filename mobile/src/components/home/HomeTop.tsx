import { Pressable, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Display } from "../look";
import { Avatar } from "./Avatar";
import { useLook } from "../../lib/appearance";

export type Mode = "outings" | "trips" | "groups";

/** Outings, Trips and Groups as three words, and you at the end: over the photo in Outings, at the same height in the others. */
export function HomeTop({
  mode,
  onMode,
  groups,
  unread,
  me,
  pro,
  overPhoto,
}: {
  mode: Mode;
  onMode: (m: Mode) => void;
  /** Whether this person has Groups at all. */
  groups: boolean;
  unread: boolean;
  me: { avatarUrl: string | null; initial: string } | null;
  pro: boolean;
  overPhoto: boolean;
}) {
  const look = useLook();
  const ink = overPhoto ? "#FFFFFF" : look.colors.text;
  const word = (id: Mode, label: string, mark = false) => {
    const on = mode === id;
    return (
      <Pressable
        key={id}
        accessibilityRole="button"
        accessibilityLabel={mark ? `${label}, new messages` : label}
        accessibilityState={{ selected: on }}
        hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        onPress={() => {
          if (on) return;
          void Haptics.selectionAsync();
          onMode(id);
        }}
        style={{ flexDirection: "row", gap: 4 }}
      >
        <Display size={19} weight="700" color={ink} style={{ opacity: on ? 1 : overPhoto ? 0.64 : 0.5, lineHeight: 26 }}>
          {label}
        </Display>
        {/* Something has been said that they have not seen; the count is on the group itself. */}
        {mark ? <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 3, backgroundColor: overPhoto && look.id === "daylight" ? "#FF5C7F" : look.colors.accent }} /> : null}
      </Pressable>
    );
  };
  return (
    <View style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 16 }}>
      {word("outings", "Outings")}
      {word("trips", "Trips")}
      {groups ? word("groups", "Groups", unread) : null}
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Avatar size={40} avatarUrl={me?.avatarUrl ?? null} initial={me?.initial || null} pro={pro} onPress={() => router.push("/profile")} />
    </View>
  );
}
