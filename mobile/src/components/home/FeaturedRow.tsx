import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { GUTTER, radius, space } from "../../theme";
import { SectionHeading } from "./SectionHeading";
import { useTheme } from "../../lib/useTheme";
import { fetchFeatured, type FeaturedVenue } from "../../lib/data";
import { useSeason } from "../../lib/season";
import { GiftRibbon } from "../season/Christmas";

/**
 * A few places worth knowing about this week.
 *
 * Kept off the tab bar on purpose. Five tabs is already the most a phone
 * should carry, and a sixth for something you read once a week would crowd
 * the four you use every time. It belongs on the home screen, above the
 * occasions, where somebody who has not decided what to do yet is already
 * looking.
 *
 * No shelf when nothing is running, rather than an empty one with a heading
 * over it: a section that is usually empty teaches people to scroll past the
 * place it sits. The ways into what's on stay either way, since those are
 * never empty (26 Dec 2026: they had gone with the shelf for two weeks).
 */
const WAYS_IN = [
  { label: "What's on", href: "/events" },
  { label: "At the cinema", href: "/events?type=movies" },
  { label: "Things to do", href: "/events?type=activities" },
] as const;

export function FeaturedRow() {
  const c = useTheme();
  const [rows, setRows] = useState<FeaturedVenue[]>([]);

  useEffect(() => {
    let active = true;
    fetchFeatured()
      .then((r) => active && setRows(r))
      // Silent. This is a shelf on a home screen, and a failure to load it is
      // not worth a message in front of somebody trying to plan an evening.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {rows.length ? (
        <>
          <SectionHeading title="Featured this week" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.md }}
          >
            {rows.map((row, i) => (
              <Card key={row.id} row={row} index={i} />
            ))}
          </ScrollView>
        </>
      ) : null}
      {/* Events, the cinema, and things to do (app/events.tsx; owner, 9 and 26 Dec 2026). */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.lg, rowGap: space.sm, paddingHorizontal: GUTTER, marginTop: rows.length ? space.md : space.xl }}>
        {WAYS_IN.map((w) => (
          <Text key={w.href} variant="subheadline" weight="600" accessibilityRole="link" suppressHighlighting style={{ color: c.accent, paddingVertical: 4 }} onPress={() => router.push(w.href)}>
            {w.label} →
          </Text>
        ))}
      </View>
    </>
  );
}

/*
 * A tap opens the venue's own page, never Instagram. A card that hands
 * somebody to another app mid-scroll is one they do not come back from;
 * the venue page has the photos, the menu and a way to plan an evening
 * there, and its own Instagram button for anybody who still wants it.
 */
function Card({ row, index }: { row: FeaturedVenue; index: number }) {
  const c = useTheme();
  const christmas = useSeason().season === "christmas";

  return (
    <Pressable
      onPress={() => router.push(row.event_id ? `/event/${row.event_id}` : `/venue/${row.venue_id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, see the place`}
      style={({ pressed }) => ({
        transform: [{ scale: pressed ? 0.98 : 1 }],
        opacity: pressed ? 0.92 : 1,
      })}
    >
      <View
        style={{
          width: 232,
          borderRadius: radius.card,
          overflow: "hidden",
          backgroundColor: c.backgroundElement,
        }}
      >
        {row.image_url ? (
          <Image
            source={{ uri: row.image_url }}
            style={{ width: "100%", height: 116, backgroundColor: c.skeleton }}
            contentFit="cover"
            transition={200}
          />
        ) : (
          /*
           * No picture is the common case: not one venue in the catalogue has
           * one yet. A flat band in the venue's own accent reads as a card that
           * has not been photographed, rather than as one that failed to load.
           */
          <View
            style={{
              height: 116,
              backgroundColor: c.backgroundSelected,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Symbol name="fork.knife" size={22} color={c.textTertiary} />
          </View>
        )}
        {/* At Christmas, wrapped like a present: a ribbon and a bow over the picture. */}
        {christmas ? (
          <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: 232, height: 116 }}>
            <GiftRibbon width={232} height={116} index={index} />
          </View>
        ) : null}

        <View style={{ padding: space.md, gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
            <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>
              {row.name}
            </Text>
            {/*
              Said plainly, every time, and not something the admin can switch
              off. Somewhere we picked because we like it and somewhere that paid
              to be here are different claims, and a reader who cannot tell them
              apart has been told neither.
            */}
            {row.is_paid ? (
              <Text
                variant="caption2"
                weight="700"
                uppercase
                style={{ color: c.textTertiary, letterSpacing: 0.4 }}
              >
                Promoted
              </Text>
            ) : null}
          </View>

          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {row.headline?.trim() || row.description?.trim() || row.area || ""}
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginTop: 3 }}>
            <Text variant="caption1" weight="600" style={{ color: c.accent }}>
              See the place
            </Text>
            <Symbol name="chevron.right" size={12} color={c.accent} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
