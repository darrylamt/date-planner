import { memo, useEffect, useRef } from "react";
import { ScrollView, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { EDGE } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import { accraToday } from "../../lib/films";

/*
 * The days something is on: an activity that is on most days, or a film. In
 * one line under its picture, so that another day is one tap and not another
 * page.
 */

const TILE = 56;
const GAP = 8;
export const STRIP = 74;

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", o);

export const DayStrip = memo(function DayStrip({
  days,
  chosen,
  starred,
  onChoose,
}: {
  days: string[];
  chosen: string;
  /** Those with something starred on them. */
  starred: ReadonlySet<string>;
  onChoose: (day: string) => void;
}) {
  const look = useLook();
  const c = look.colors;
  const today = accraToday();
  const strip = useRef<ScrollView>(null);
  // Opened on a day further along, it starts where that day is.
  const first = useRef(days.indexOf(chosen));
  useEffect(() => {
    if (first.current > 3) strip.current?.scrollTo({ x: (first.current - 2) * (TILE + GAP), animated: false });
  }, []);
  return (
    <ScrollView ref={strip} horizontal nestedScrollEnabled scrollsToTop={false} showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" contentContainerStyle={{ gap: GAP, paddingHorizontal: EDGE }} style={{ height: STRIP, flexGrow: 0 }}>
      {days.map((d) => {
        const on = d === chosen;
        const ink = on ? look.onPrimary : c.text;
        return (
          <PressScale
            key={d}
            to={0.94}
            accessibilityRole="radio"
            accessibilityLabel={`${part(d, { weekday: "long", day: "numeric", month: "long" })}${starred.has(d) ? ", starred" : ""}`}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              onChoose(d);
            }}
            style={{ width: TILE, height: STRIP, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? look.primary : look.tile, borderWidth: 1, borderColor: on ? look.primary : look.tileEdge }}
          >
            <Body size={12.5} weight="600" color={ink} numberOfLines={1} style={{ lineHeight: 16, opacity: on ? 0.86 : 0.7 }}>
              {d === today ? "Today" : part(d, { weekday: "short" })}
            </Body>
            <Display size={24} weight="700" color={ink} style={{ lineHeight: 29 }}>
              {String(Number(d.slice(8)))}
            </Display>
            <View style={{ flexDirection: "row", gap: 3, alignItems: "center" }}>
              {starred.has(d) ? <Symbol name="star.fill" size={10} color={on ? look.onPrimary : look.primary} /> : null}
              <Body size={12.5} weight="600" color={ink} numberOfLines={1} style={{ lineHeight: 16, opacity: on ? 0.86 : 0.7 }}>
                {part(d, { month: "short" })}
              </Body>
            </View>
          </PressScale>
        );
      })}
    </ScrollView>
  );
});

/** The times there are on that day, to pick one of. */
export function Times<T extends { id: string; says: string; aloud: string }>({ times, chosen, starred, onChoose }: { times: T[]; chosen: string; starred: ReadonlySet<string>; onChoose: (t: T) => void }) {
  const look = useLook();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
      {times.map((t) => {
        const on = t.id === chosen;
        const ink = on ? look.onPrimary : look.colors.text;
        return (
          <PressScale
            key={t.id}
            to={0.95}
            accessibilityRole="radio"
            accessibilityLabel={`${t.aloud}${starred.has(t.id) ? ", starred" : ""}`}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              onChoose(t);
            }}
            style={{ minWidth: 82, height: 46, borderRadius: 23, paddingHorizontal: 16, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center", backgroundColor: on ? look.primary : look.tile, borderWidth: 1, borderColor: on ? look.primary : look.tileEdge }}
          >
            {starred.has(t.id) ? <Symbol name="star.fill" size={11} color={on ? look.onPrimary : look.primary} /> : null}
            <Body size={16} weight="700" color={ink}>
              {t.says}
            </Body>
          </PressScale>
        );
      })}
    </View>
  );
}
