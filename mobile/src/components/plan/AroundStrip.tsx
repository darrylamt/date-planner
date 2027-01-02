import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import type { SymbolViewProps } from "expo-symbols";
import { Body } from "../look";
import { Symbol } from "../Symbol";
import { useLook } from "../../lib/appearance";
import type { RoundPlace } from "../../lib/roundPlace";
import { roundEventSays, type RoundEvent } from "../../lib/roundEvent";
import { smallPicture } from "../../lib/smallPicture";
import { VENUE_KIND } from "../../lib/venueKinds";

/**
 * What a plan is being built round, above every question, and a way to plan
 * without it. Where to go is answered while it is here, so that is not asked
 * (app/plan/new.tsx). A film's is FilmStrip, which has a poster.
 */
export function AroundStrip({ picture, name, line, lines = 1, without, onRemove }: { picture: ReactNode; name: string; line: string | null; lines?: number; /** "Plan without ..." */ without: string; onRemove: () => void }) {
  const look = useLook();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingRight: 6, borderRadius: 20, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
    >
      {picture}
      <View style={{ flex: 1, gap: 1 }}>
        <Body size={12} weight="600" tone="secondary">
          Planning around
        </Body>
        <Body size={16} weight="700" numberOfLines={1}>
          {name}
        </Body>
        {line ? (
          <Body size={13} weight="500" tone="secondary" numberOfLines={lines}>
            {line}
          </Body>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Plan without ${without}`}
        onPress={onRemove}
        hitSlop={6}
        style={({ pressed }) => ({ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
      >
        <Symbol name="xmark" size={14} weight="semibold" color={look.colors.textSecondary} />
      </Pressable>
    </View>
  );
}

function Square({ url, icon }: { url: string | null; icon: SymbolViewProps["name"] }) {
  const look = useLook();
  return (
    <View style={{ width: 48, height: 48, borderRadius: 13, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: look.colors.backgroundSelected }}>
      {url ? <Image source={{ uri: smallPicture(url, 256) }} style={{ width: 48, height: 48 }} contentFit="cover" transition={150} /> : <Symbol name={icon} size={18} color={look.colors.textSecondary} />}
    </View>
  );
}

export function PlaceStrip({ place, onRemove }: { /** Null until it is read. */ place: RoundPlace | null; onRemove: () => void }) {
  return (
    <AroundStrip
      picture={<Square url={place?.photo ?? null} icon="mappin" />}
      name={place?.name ?? "The place you picked"}
      line={place ? [VENUE_KIND[place.type], place.area].filter(Boolean).join(" · ") : null}
      without={place?.name ?? "it"}
      onRemove={onRemove}
    />
  );
}

/** An event or an activity: when it is, or that it is not on for what they are asking now. */
export function EventStrip({ around, startTime, hours, onRemove }: { around: RoundEvent; startTime: string; hours: number; onRemove: () => void }) {
  const { event } = around;
  return (
    <AroundStrip
      picture={<Square url={event?.image_url ?? event?.venue?.image_url ?? null} icon="ticket" />}
      name={event?.title ?? "What you picked"}
      line={roundEventSays(around, { startTime, hours })}
      lines={2}
      without={event?.title ?? "it"}
      onRemove={onRemove}
    />
  );
}
