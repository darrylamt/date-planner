import { useState } from "react";
import { SectionList, View } from "react-native";
import { Redirect, Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DayTitle, KindSwitch, ListRow } from "../src/components/chat/EventsList";
import { daysAsked, daysOf, heldList, kindsIn, type Kind } from "../src/lib/chatList";
import { GUTTER, space } from "../src/theme";
import { useTheme } from "../src/lib/useTheme";

/**
 * A list Durobot gave, whole and on its own page (owner, 31 Dec 2026), for
 * when the conversation shows only the start of it. The day stays at the top
 * while its events go by. Opening one and coming back lands in the same place.
 */
export default function Listed() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  // Kept as it was opened: another list opened later is another page.
  const [held] = useState(heldList);
  const [kind, setKind] = useState<Kind>(held?.kind ?? "events");
  // Reached without one, from a link or after a restart: what's on is the same thing, read afresh.
  if (!held) return <Redirect href="/events" />;
  const { list } = held;
  return (
    <>
      <Stack.Screen options={{ title: daysAsked(list) }} />
      <SectionList
        key={kind}
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        sections={daysOf(list, kind)}
        keyExtractor={(row, i) => `${row.id ?? row.title}:${row.date}:${i}`}
        stickySectionHeadersEnabled
        initialNumToRender={14}
        ListHeaderComponent={
          kindsIn(list).length > 1 ? (
            <View style={{ paddingHorizontal: GUTTER, paddingTop: space.md, marginBottom: -space.md }}>
              <KindSwitch list={list} kind={kind} onChange={setKind} />
            </View>
          ) : null
        }
        renderSectionHeader={({ section }) => (section.date ? <View style={{ backgroundColor: c.background }}><DayTitle date={section.date} pad={GUTTER} /></View> : <View style={{ height: space.md }} />)}
        renderItem={({ item }) => <ListRow row={item} kind={kind} pad={GUTTER} />}
      />
    </>
  );
}
