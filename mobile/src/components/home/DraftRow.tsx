import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Symbol } from "../Symbol";
import { Body } from "../look";
import { useLook } from "../../lib/appearance";
import type { Draft } from "../../lib/draft";
import { longDate } from "../../lib/format";
import { TOTAL_STEPS } from "../../lib/planConstants";
import { smallPicture } from "../../lib/smallPicture";

/** A plan they have begun, or built and not saved. Once saved it is no longer in progress: it is in Plans. */
export const inProgress = (d: Draft | null): boolean => Boolean(d?.inputs && !d.shareSlug && (d.itinerary || d.step));

export function DraftRow({ draft }: { draft: Draft }) {
  const look = useLook();
  const done = draft.itinerary ? TOTAL_STEPS : Math.min(draft.step ?? 0, TOTAL_STEPS);
  const pct = Math.round((done / TOTAL_STEPS) * 100);
  const image = draft.itinerary?.stops?.[0]?.image_url ?? null;
  return (
    <Pressable
      onPress={() => router.push("/plan/new")}
      accessibilityRole="button"
      accessibilityLabel="Open your plan in progress"
      style={({ pressed }) => ({
        minHeight: 66,
        borderRadius: 24,
        backgroundColor: look.tile,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingLeft: 13,
        paddingRight: 18,
        overflow: "hidden",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {image ? (
        <Image source={{ uri: smallPicture(image, 128) }} style={{ width: 42, height: 42, borderRadius: 21 }} contentFit="cover" />
      ) : (
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: look.tile, alignItems: "center", justifyContent: "center" }}>
          <Symbol name="calendar" size={16} color={look.colors.textSecondary} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Body size={15} weight="600" numberOfLines={1}>
          {draft.itinerary ? draft.itinerary.title : `Plan for ${longDate(draft.inputs!.date)}`}
        </Body>
        <Body size={13} tone="secondary">
          {draft.itinerary ? "Ready to view" : `${pct}% done`}
        </Body>
      </View>
      <Symbol name="arrow.right" size={15} weight="bold" color={look.colors.accent} />
      {draft.itinerary ? null : <View style={{ position: "absolute", left: 0, bottom: 0, height: 3, width: `${pct}%`, backgroundColor: look.primary }} />}
    </Pressable>
  );
}
