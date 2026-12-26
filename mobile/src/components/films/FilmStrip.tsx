import { Pressable, View } from "react-native";
import { Body } from "../look";
import { Symbol } from "../Symbol";
import { useLook } from "../../lib/appearance";
import { FilmPoster } from "./FilmPoster";
import { dayName, shortTime, type Cinema, type Film, type FilmShowing } from "../../lib/films";

/**
 * The film a plan is being built round, above every question: which showing,
 * and a way to plan without it. Its day and its cinema are answers already,
 * so those questions are not asked while it is here (app/plan/new.tsx).
 */
export function FilmStrip({
  film,
  showing,
  cinema,
  gone,
  onRemove,
}: {
  /** Null until the films are read, or when it is off. */
  film: Film | null;
  showing: FilmShowing | null;
  cinema: Cinema | null;
  /** The films are read, and that showing is not among them any more. */
  gone: boolean;
  onRemove: () => void;
}) {
  const look = useLook();
  const line = gone
    ? film
      ? "That showing has passed. We'll look for another one on your day."
      : "It isn't showing any more. Take it off to plan without it."
    : showing
      ? [dayName(showing.date), shortTime(showing.time), cinema?.name].filter(Boolean).join(" · ")
      : "At Silverbird";
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingRight: 6, borderRadius: 20, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}
    >
      <FilmPoster uri={film?.poster ?? null} title={film?.title ?? "The film"} width={38} corner={8} />
      <View style={{ flex: 1, gap: 1 }}>
        <Body size={12} weight="600" tone="secondary">
          Planning around
        </Body>
        <Body size={16} weight="700" numberOfLines={1}>
          {film?.title ?? "The film you picked"}
        </Body>
        <Body size={13} weight="500" tone="secondary" numberOfLines={2}>
          {line}
        </Body>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Plan without ${film?.title ?? "the film"}`}
        onPress={onRemove}
        hitSlop={6}
        style={({ pressed }) => ({ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
      >
        <Symbol name="xmark" size={14} weight="semibold" color={look.colors.textSecondary} />
      </Pressable>
    </View>
  );
}
