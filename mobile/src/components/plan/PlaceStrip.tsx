import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { Body } from "../look";
import { Symbol } from "../Symbol";
import { useLook } from "../../lib/appearance";
import { smallPicture } from "../../lib/smallPicture";
import { VENUE_KIND } from "../../lib/venueKinds";
import type { RoundPlace } from "../../lib/roundPlace";

/**
 * The place a plan is being built round, above every question, and a way to
 * plan without it. Where to go is answered while it is here, so that is not
 * asked (app/plan/new.tsx). The film's own strip is FilmStrip.
 */
export function PlaceStrip({ place, onRemove }: { /** Null until it is read. */ place: RoundPlace | null; onRemove: () => void }) {
  const look = useLook();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingRight: 6, borderRadius: 20, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
    >
      <View style={{ width: 48, height: 48, borderRadius: 13, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: look.colors.backgroundSelected }}>
        {place?.photo ? (
          <Image source={{ uri: smallPicture(place.photo, 256) }} style={{ width: 48, height: 48 }} contentFit="cover" transition={150} />
        ) : (
          <Symbol name="mappin" size={18} color={look.colors.textSecondary} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Body size={12} weight="600" tone="secondary">
          Planning around
        </Body>
        <Body size={16} weight="700" numberOfLines={1}>
          {place?.name ?? "The place you picked"}
        </Body>
        {place ? (
          <Body size={13} weight="500" tone="secondary" numberOfLines={1}>
            {[VENUE_KIND[place.type], place.area].filter(Boolean).join(" · ")}
          </Body>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Plan without ${place?.name ?? "it"}`}
        onPress={onRemove}
        hitSlop={6}
        style={({ pressed }) => ({ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
      >
        <Symbol name="xmark" size={14} weight="semibold" color={look.colors.textSecondary} />
      </Pressable>
    </View>
  );
}
