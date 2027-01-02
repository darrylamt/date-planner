import { memo, useState, type ReactNode } from "react";
import { LayoutAnimation, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { SymbolViewProps } from "expo-symbols";
import { Body, Display } from "../look";
import { PAY_SAFELY_VENUE } from "../PaySafely";
import { Symbol } from "../Symbol";
import { EDGE } from "./VenueTop";
import { HAIRLINE } from "../../theme";
import { useLook } from "../../lib/appearance";
import type { VenueDetail } from "../../lib/data";
import { ghs } from "../../lib/format";
import { weekInWords } from "../../lib/hours";

/*
 * What is worth knowing before going, in as few words as say it: when it is
 * open, who it suits, and whatever else we know of the place. What we do not
 * know is left out, except its hours, which people would otherwise guess.
 */

/** Who it suits, as it is said in a list. */
const SUITS: Record<string, string> = {
  date_night: "a date",
  first_date: "a first date",
  friend_outing: "friends",
  casual_hangout: "hanging out",
  solo_day: "a solo day",
  birthday: "a birthday",
  anniversary: "an anniversary",
  celebration: "a celebration",
  graduation: "a graduation",
  family_day: "family",
  business_meeting: "a meeting",
};
/** What it is like there. */
const LIKE: Record<string, string> = {
  beach: "by the sea",
  casual: "casual",
  calm: "calm",
  chill: "laid back",
  foodie: "for the food",
  lively: "lively",
  fun: "fun",
  outdoorsy: "in the open air",
  upscale: "smart",
  romantic: "romantic",
  scenic: "with a view",
  artsy: "arty",
  adventurous: "adventurous",
  dancing: "dancing",
  sporty: "sporty",
  family_friendly: "good with children",
};

const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const listed = (words: string[]) => first(words.join(", "));

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Today's hours and the week's. From the times when we have them, and from Google's own lines when those are all there is. */
function hoursOf(venue: VenueDetail, weekday: number): { today: string; week: { day: string; hours: string; now: boolean }[] } | null {
  if (venue.opening_periods) {
    const week = weekInWords(venue.opening_periods).map((d) => ({ day: d.day, hours: d.hours, now: d.weekday === weekday }));
    const today = week.find((d) => d.now)?.hours;
    if (week.every((d) => d.hours === "Day and night")) return { today: "Open day and night", week: [] };
    return today ? { today: today === "Closed" ? "Closed today" : `Today ${today.charAt(0).toLowerCase()}${today.slice(1)}`, week } : null;
  }
  const lines = (venue.opening_hours_text ?? []).map((l) => ({ day: l.slice(0, l.indexOf(":")), hours: l.slice(l.indexOf(":") + 1).trim(), now: l.startsWith(WEEK[weekday]) }));
  const today = lines.find((d) => d.now)?.hours;
  return today ? { today: today === "Closed" ? "Closed today" : `Today ${today}`, week: lines } : null;
}

/** One line of it. On an event's page and a film's too. */
export function Fact({ icon, title, sub, more, onPress, first = false }: { icon: SymbolViewProps["name"]; title: string; sub?: string | null; /** What it opens to. */ more?: ReactNode; /** For one that goes somewhere. */ onPress?: () => void; /** Under something with a line of its own. */ first?: boolean }) {
  const look = useLook();
  const c = look.colors;
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      accessibilityRole={more || onPress ? "button" : undefined}
      accessibilityState={more ? { expanded: open } : undefined}
      disabled={!more && !onPress}
      onPress={() => {
        void Haptics.selectionAsync();
        if (onPress) return onPress();
        LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
        setOpen(!open);
      }}
      style={{ borderTopWidth: first ? 0 : HAIRLINE, borderTopColor: c.border, paddingVertical: 14 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Symbol name={icon} size={20} color={c.accent} />
        <View style={{ flex: 1 }}>
          <Body size={16} weight="600" style={{ lineHeight: 21 }}>
            {title}
          </Body>
          {sub ? (
            <Body size={14} tone="secondary" style={{ lineHeight: 19 }}>
              {sub}
            </Body>
          ) : null}
        </View>
        {more || onPress ? <Symbol name={onPress ? "chevron.right" : open ? "chevron.up" : "chevron.down"} size={13} weight="semibold" color={c.textTertiary} /> : null}
      </View>
      {open ? <View style={{ paddingLeft: 34, paddingTop: 8 }}>{more}</View> : null}
    </Pressable>
  );
}

export const GoodToKnow = memo(function GoodToKnow({
  venue,
  weekday,
  hoursSaid,
  doorSaid,
  reachable,
  callable,
}: {
  venue: VenueDetail;
  /** 0 is Sunday, in Ghana. */
  weekday: number;
  /** When to come is on the page already, as the times of its films. */
  hoursSaid: boolean;
  /** What it costs to walk in is at the top already, as its price. */
  doorSaid: boolean;
  /** There is somebody to call, write to or book with, so there is somebody to be careful of. */
  reachable: boolean;
  callable: boolean;
}) {
  const hours = hoursOf(venue, weekday);
  const suits = venue.best_for.map((b) => SUITS[b]).filter(Boolean).slice(0, 4);
  const like = venue.vibe_tags.map((t) => LIKE[t]).filter(Boolean).slice(0, 4);
  const entry = venue.entry_fee_ghs;
  return (
    <View style={{ paddingHorizontal: EDGE, paddingTop: 34 }}>
      <Display size={27} weight="800" style={{ lineHeight: 36, letterSpacing: -0.9, marginBottom: 7 }}>
        Good to know
      </Display>
      {venue.description ? (
        <Body size={16} tone="secondary" style={{ lineHeight: 23, marginBottom: 14 }}>
          {venue.description}
        </Body>
      ) : null}

      {hoursSaid ? null : hours ? (
        <Fact icon="clock" title={hours.today} more={hours.week.length ? <Week week={hours.week} /> : undefined} />
      ) : venue.type === "stay" ? null : (
        // Not "closed": nobody has recorded them.
        <Fact icon="clock" title="We don't have their hours" sub={callable ? "Call before you go" : "Check before you go"} />
      )}
      {suits.length ? <Fact icon="person.2" title={listed(suits)} sub={like.length ? listed(like) : null} /> : like.length ? <Fact icon="sparkles" title={listed(like)} /> : null}
      {venue.cuisines.length ? <Fact icon="fork.knife" title={listed(venue.cuisines.map((k) => first(k.replace(/_/g, " "))))} /> : null}
      {/* At a club it is the question. Unknown says nothing, rather than "free". */}
      {entry != null && !doorSaid ? <Fact icon="ticket" title={entry > 0 ? `${ghs(entry)} to get in` : "Free to get in"} /> : null}
      {venue.reservation_required ? <Fact icon="calendar" title="Book ahead" /> : null}
      {venue.dress_code ? <Fact icon="tshirt" title={venue.dress_code} /> : null}
      {venue.max_party_size ? <Fact icon="person.3" title={`Groups up to ${venue.max_party_size}`} /> : null}
      {/* Only what somebody asked the venue. Null is "nobody has asked", not "no". */}
      {venue.has_vegetarian_options === true ? <Fact icon="leaf" title="Vegetarian options" /> : null}
      {reachable ? (
        <Fact
          icon="checkmark.shield"
          title="Never send money over a call"
          more={
            <Body size={15} tone="secondary" style={{ lineHeight: 21 }}>
              {PAY_SAFELY_VENUE}
            </Body>
          }
        />
      ) : null}
    </View>
  );
});

function Week({ week }: { week: { day: string; hours: string; now: boolean }[] }) {
  return (
    <View style={{ gap: 7 }}>
      {week.map((d) => (
        <View key={d.day} accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: 14 }}>
          <Body size={15} weight={d.now ? "700" : "500"} tone={d.now ? "primary" : "secondary"} style={{ lineHeight: 20 }}>
            {d.day}
          </Body>
          <Body size={15} weight={d.now ? "700" : "500"} tone={d.now ? "primary" : "secondary"} style={{ lineHeight: 20, flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] }}>
            {d.hours}
          </Body>
        </View>
      ))}
    </View>
  );
}
