import { memo, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { Segmented } from "../Segmented";
import { HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { eventPrice } from "../../lib/events";
import { smallPicture } from "../../lib/smallPicture";
import { dayName, daysOf, howManyOf, kindsIn, openList, shortDate, shortTime, type Kind } from "../../lib/chatList";
import type { ChatList, ChatListRow } from "../../lib/types";

/** What is shown of a list before its button, where it is not the answer just given. */
const FEW = 5;
/** Of the answer just given, all of it. A month asked about was 70 rows; past this the rest is on its own page. */
const PLENTY = 90;
const PICTURE = 48;

/**
 * Everything on for the days somebody asked about, by day (owner, 31 Dec
 * 2026: all of it, as a list, and few words). Durobot says how many, and this
 * is the answer. Each row opens the event, and a weekly night opens its venue.
 *
 * `whole` is for the answer just given. A list met again further up, in an
 * old conversation or in a group, shows its start and a button.
 */
export function EventsList({ list, whole }: { list: ChatList; whole: boolean }) {
  const c = useTheme();
  const kinds = kindsIn(list);
  const [kind, setKind] = useState<Kind>(kinds[0] ?? "events");
  const days = daysOf(list, kind);
  const rows = days.reduce((n, d) => n + d.data.length, 0);
  // One more than a few is shown rather than hidden behind a button.
  const shown = whole ? (rows > PLENTY ? PLENTY : rows) : rows > FEW + 1 ? FEW : rows;
  let left = shown;

  return (
    <View
      style={{
        marginTop: space.xs,
        marginBottom: space.md,
        borderRadius: radius.card,
        overflow: "hidden",
        backgroundColor: c.backgroundElement,
        borderWidth: HAIRLINE,
        borderColor: c.border,
        paddingTop: space.sm,
        paddingBottom: shown < rows ? 0 : space.sm,
      }}
    >
      {kinds.length > 1 ? (
        <View style={{ paddingHorizontal: space.md, paddingTop: space.xs, marginBottom: -space.sm }}>
          <KindSwitch list={list} kind={kind} onChange={setKind} />
        </View>
      ) : null}
      {days.map((day) => {
        const here = day.data.slice(0, Math.max(0, left));
        left -= here.length;
        return here.length ? (
          <View key={day.date ?? "any"}>
            {day.date ? <DayTitle date={day.date} pad={space.md} /> : null}
            {here.map((row, i) => (
              <ListRow key={`${row.id ?? row.title}:${i}`} row={row} kind={kind} pad={space.md} />
            ))}
          </View>
        ) : null;
      })}
      {shown < rows ? (
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            openList(list, kind);
          }}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 48,
            marginTop: space.sm,
            alignItems: "center",
            justifyContent: "center",
            borderTopWidth: HAIRLINE,
            borderTopColor: c.border,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text variant="subheadline" tone="tint" weight="700">
            See all {howManyOf(list, kind)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Under the few Durobot suggested: the rest of what matched, on its own page. */
export function SeeAll({ list, inset }: { list: ChatList; inset: number }) {
  const c = useTheme();
  const kind = kindsIn(list)[0];
  if (!kind) return null;
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        openList(list, kind);
      }}
      accessibilityRole="button"
      hitSlop={4}
      style={({ pressed }) => ({
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginLeft: inset,
        marginBottom: space.md,
        paddingHorizontal: space.md,
        height: 36,
        borderRadius: radius.pill,
        backgroundColor: c.backgroundElement,
        borderWidth: HAIRLINE,
        borderColor: c.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text variant="footnote" tone="tint" weight="700">
        See all {howManyOf(list, kind)}
      </Text>
      <Symbol name="chevron.right" size={11} color={c.accent} weight="semibold" />
    </Pressable>
  );
}

/** Events, or things to do: never one list, since a class is not an event. */
export function KindSwitch({ list, kind, onChange }: { list: ChatList; kind: Kind; onChange: (k: Kind) => void }) {
  return (
    <Segmented
      options={[
        { value: "events", label: `Events ${list.counts.events}` },
        { value: "activities", label: `Things to do ${list.counts.activities}` },
      ]}
      value={kind}
      onChange={onChange}
    />
  );
}

/** "Today 31 Dec", "Saturday 2 Jan". */
export function DayTitle({ date, pad }: { date: string; pad: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${dayName(date)} ${shortDate(date)}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 6, paddingHorizontal: pad, paddingTop: space.md, paddingBottom: space.xs }}>
      <Text variant="title3" weight="700">
        {dayName(date)}
      </Text>
      <Text variant="subheadline" tone="secondary">
        {shortDate(date)}
      </Text>
    </View>
  );
}

/** One thing on: its picture, its name, when and where, and what it costs. */
export const ListRow = memo(function ListRow({ row, kind, pad }: { row: ChatListRow; kind: Kind; pad: number }) {
  const c = useTheme();
  // A picture that will not load leaves the same tile as having none.
  const [failed, setFailed] = useState(false);
  const price = eventPrice(row.price);
  const when = [row.note, row.start ? shortTime(row.start) : null].filter(Boolean).join(", ");
  // The line may be cut at its end. Most things to do are on most days, so there the place comes first.
  const line = [row.who, ...(kind === "activities" ? [row.where, when] : [when, row.where])].filter(Boolean).join(" · ");
  const to = row.id ? (`/event/${row.id}` as const) : row.venue_id ? (`/venue/${row.venue_id}` as const) : null;
  return (
    <Pressable
      onPress={
        to
          ? () => {
              void Haptics.selectionAsync();
              router.push(to);
            }
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={[row.title, line.replace(/ · /g, ", "), price].filter(Boolean).join(", ")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: pad, paddingVertical: 7, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: PICTURE, height: PICTURE, borderRadius: radius.row, overflow: "hidden", backgroundColor: c.backgroundSunken, alignItems: "center", justifyContent: "center" }}>
        {row.image && !failed ? (
          <Image source={{ uri: smallPicture(row.image, 128) }} style={{ width: PICTURE, height: PICTURE }} contentFit="cover" onError={() => setFailed(true)} />
        ) : (
          <Symbol name="ticket" size={18} color={c.textTertiary} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="callout" weight="600" numberOfLines={2}>
          {row.title}
        </Text>
        {line ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {line}
          </Text>
        ) : null}
      </View>
      {price ? (
        <Text variant="footnote" tone="tint" weight="700">
          {price}
        </Text>
      ) : null}
    </Pressable>
  );
});
