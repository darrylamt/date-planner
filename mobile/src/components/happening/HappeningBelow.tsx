import { useState } from "react";
import { LayoutAnimation, Linking, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import type { SymbolViewProps } from "expo-symbols";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { EDGE } from "../venue/VenueTop";
import { HAIRLINE } from "../../theme";
import { useLook } from "../../lib/appearance";
import { smallPicture } from "../../lib/smallPicture";

/*
 * What is under the picture of an event, an activity or a film: what it is,
 * and where. In as few words as say it.
 */

/** How much of a long text is shown before it is asked for. */
const LINES = 7;

/** What it is, in the organiser's own words, or Wikipedia's for a film. */
export function About({ text, credit }: { text: string; /** Whose words they are, when they have to be credited. */ credit?: { says: string; url: string } }) {
  const c = useLook().colors;
  const [open, setOpen] = useState(false);
  // Measured in letters: a phone says how many lines there are only once they are drawn, and the page would move.
  const long = text.length > 420;
  return (
    <View style={{ paddingHorizontal: EDGE, paddingTop: 26 }}>
      <Display size={27} weight="800" style={{ lineHeight: 36, letterSpacing: -0.9, marginBottom: 7 }}>
        About
      </Display>
      <Body size={16} tone="secondary" numberOfLines={long && !open ? LINES : undefined} style={{ lineHeight: 23 }}>
        {text}
      </Body>
      {long || credit ? (
        <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 8 }}>
          {long ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              hitSlop={10}
              onPress={() => {
                void Haptics.selectionAsync();
                LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
                setOpen(!open);
              }}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Body size={16} weight="700" color={c.accent}>
                {open ? "Less" : "More"}
              </Body>
            </Pressable>
          ) : null}
          {credit ? (
            <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(credit.url)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Body size={13} tone="tertiary">
                {credit.says}
              </Body>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Where it is: its own page on a tap, and the way there beside it. */
export function PlaceRow({ id, name, area, photo, icon = "mappin.and.ellipse", maps }: { /** Null where the place has no page. */ id: string | null; name: string; area: string | null; photo: string | null; icon?: SymbolViewProps["name"]; maps: string }) {
  const look = useLook();
  const c = look.colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24, marginHorizontal: EDGE, paddingVertical: 14, borderTopWidth: HAIRLINE, borderBottomWidth: HAIRLINE, borderColor: c.border }}>
      <Pressable
        accessibilityRole={id ? "button" : "text"}
        accessibilityLabel={[name, area].filter(Boolean).join(", ")}
        accessibilityHint={id ? "Opens the place" : undefined}
        disabled={!id}
        onPress={() => router.push(`/venue/${id}`)}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, opacity: pressed ? 0.65 : 1 })}
      >
        <View style={{ width: 60, height: 60, borderRadius: 16, overflow: "hidden", backgroundColor: look.tile, alignItems: "center", justifyContent: "center" }}>
          {photo ? <Image source={{ uri: smallPicture(photo, 256) }} style={{ width: 60, height: 60 }} contentFit="cover" transition={150} /> : <Symbol name={icon} size={23} color={c.accent} />}
        </View>
        <View style={{ flex: 1 }}>
          <Body size={17} weight="700" numberOfLines={2} style={{ lineHeight: 22 }}>
            {name}
          </Body>
          {area ? (
            <Body size={14} tone="secondary" numberOfLines={1} style={{ lineHeight: 19 }}>
              {area}
            </Body>
          ) : null}
        </View>
      </Pressable>
      <PressScale
        to={0.92}
        accessibilityRole="button"
        accessibilityLabel={`Directions to ${name}`}
        onPress={() => void Linking.openURL(maps)}
        hitSlop={4}
        style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: c.backgroundSelected }}
      >
        <Symbol name="location" size={20} weight="medium" color={c.text} />
      </PressScale>
    </View>
  );
}

/** The way to a place we hold no map link for. */
export const mapsTo = (name: string, area: string | null) => `https://maps.apple.com/?q=${encodeURIComponent(`${name} ${area ?? ""} Accra`.replace(/\s+/g, " "))}`;
