import { View } from "react-native";
import { Image } from "expo-image";
import { Text } from "../Text";
import { useTheme } from "../../lib/useTheme";
import type { Person } from "../../lib/rooms";

/** Muted enough to sit beside a photo, and all dark enough for white letters. */
const HUES = ["#B4536B", "#4A5B9E", "#A06B14", "#0F766E", "#7E4E92", "#4C7A56", "#AD5B3B", "#556570"];

/** The same colour for the same person or group, everywhere it appears. From the start of its id, which is all an invitation is told of a group's (/api/rooms/join). */
export function hueOf(id: string): string {
  let n = 0;
  for (let i = 0; i < Math.min(id.length, 8); i += 1) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return HUES[n % HUES.length];
}

const initials = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

/** Somebody in a group: their picture, or their initial on a colour of their own. */
export function Face({ person, size = 30 }: { person: Person | null | undefined; size?: number }) {
  const c = useTheme();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (person?.photo) return <Image source={{ uri: person.photo }} style={{ ...round, backgroundColor: c.backgroundSunken }} contentFit="cover" transition={120} />;
  return (
    <View style={{ ...round, backgroundColor: person ? hueOf(person.id) : c.borderStrong, alignItems: "center", justifyContent: "center" }}>
      <Text weight="700" allowFontScaling={false} style={{ color: "#FFFFFF", fontSize: size * 0.42, lineHeight: size * 0.56, letterSpacing: 0 }}>
        {initials(person?.name ?? "?")}
      </Text>
    </View>
  );
}

/** A few faces overlapping, for who voted or who is coming. */
export function Faces({ people, size = 20, max = 4, edge }: { people: (Person | null | undefined)[]; size?: number; max?: number; edge?: string }) {
  const c = useTheme();
  if (!people.length) return null;
  const shown = people.slice(0, max);
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map((p, i) => (
        <View key={p?.id ?? i} style={{ marginLeft: i ? -size * 0.32 : 0, borderRadius: size, borderWidth: 1.5, borderColor: edge ?? c.backgroundElement }}>
          <Face person={p} size={size} />
        </View>
      ))}
      {people.length > max ? (
        <Text variant="caption2" tone="secondary" style={{ marginLeft: 4 }}>
          +{people.length - max}
        </Text>
      ) : null}
    </View>
  );
}

/** A group's own mark: its first letter, on its colour. */
export function GroupMark({ id, name, size = 48 }: { id: string; name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: hueOf(id), alignItems: "center", justifyContent: "center" }}>
      <Text weight="800" allowFontScaling={false} style={{ color: "#FFFFFF", fontSize: size * 0.42, lineHeight: size * 0.54, letterSpacing: -0.3 }}>
        {initials(name)}
      </Text>
    </View>
  );
}
