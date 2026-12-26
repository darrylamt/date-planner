import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Stack, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../../src/components/Text";
import { Field } from "../../src/components/Field";
import { Symbol } from "../../src/components/Symbol";
import { ActionBar, Button } from "../../src/components/Button";
import { DayCalendar } from "../../src/components/plan/DayCalendar";
import { Agreement } from "../../src/components/groups/Agreement";
import { GroupPlanSheet } from "../../src/components/groups/GroupPlanSheet";
import { homeBackOption } from "../../src/components/HomeBack";
import { Display } from "../../src/components/look";
import { GUTTER, radius, space } from "../../src/theme";
import { useTheme } from "../../src/lib/useTheme";
import { registerForPush } from "../../src/lib/push";
import { refreshGroups } from "../../src/lib/groupList";
import { dayWords, startGroup, todayIso, type Lifespan } from "../../src/lib/rooms";

/**
 * Starting a group: what it is called, and whether it is for good or for one
 * outing. A temporary one tidies itself into the archive a few days after
 * its day; a permanent one stays until somebody archives it.
 */
export default function NewGroup() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [lifespan, setLifespan] = useState<Lifespan>("permanent");
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selling, setSelling] = useState(false);
  const ready = name.trim().length > 0 && !busy;

  async function start() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const r = await startGroup({ name: name.trim(), lifespan, event_date: lifespan === "temporary" ? day : null });
    setBusy(false);
    if (!r.ok) {
      // The plan lapsed since the button was tapped, or never reached the server.
      if (r.reason === "group_plan") return setSelling(true);
      return setError(r.message);
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void refreshGroups({ force: true });
    // A group nobody hears from is an empty one: the first is where to ask.
    void registerForPush();
    router.replace(`/group/${r.id}`);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: "", ...homeBackOption() }} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: space.xl, gap: space.lg }} keyboardShouldPersistTaps="handled">
        <Display size={36} weight="700">
          Start a group
        </Display>

        <Field
          label="What's it called?"
          value={name}
          onChangeText={(t) => setName(t.slice(0, 50))}
          placeholder="The Friday lot"
          autoFocus
          returnKeyType="done"
          autoCapitalize="sentences"
        />

        <View style={{ gap: space.sm }}>
          <Kind on={lifespan === "permanent"} icon="person.3.fill" title="For good" body="Your friends, your team, your family. It stays until you archive it." onPress={() => setLifespan("permanent")} />
          <Kind on={lifespan === "temporary"} icon="calendar" title="For one outing" body="A birthday, a trip, a night out. It archives itself a few days after." onPress={() => setLifespan("temporary")} />
        </View>

        {lifespan === "temporary" ? (
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text variant="headline">{day ? dayWords(day) : "Which day? You can set it later"}</Text>
              {day ? (
                <Pressable onPress={() => setDay(null)} hitSlop={10} accessibilityRole="button">
                  <Text variant="subheadline" weight="600" tone="tint">
                    Not sure yet
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <DayCalendar value={day ?? todayIso()} min={todayIso()} onChange={setDay} />
          </View>
        ) : null}

        <Agreement verb="start" />
        {error ? (
          <Text variant="footnote" tone="red">
            {error}
          </Text>
        ) : null}
      </ScrollView>
      <ActionBar>
        <Button title="Agree and start" onPress={() => void start()} disabled={!ready} loading={busy} />
      </ActionBar>

      <GroupPlanSheet
        visible={selling}
        onClose={() => setSelling(false)}
        onReady={() => {
          setSelling(false);
          void start();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function Kind({ on, icon, title, body, onPress }: { on: boolean; icon: "person.3.fill" | "calendar"; title: string; body: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        padding: space.lg,
        borderRadius: radius.card,
        backgroundColor: on ? c.accentSoft : c.backgroundElement,
        borderWidth: 1.5,
        borderColor: on ? c.accent : c.border,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Symbol name={icon} size={22} color={on ? c.accent : c.textSecondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="footnote" tone="secondary">
          {body}
        </Text>
      </View>
      <Symbol name={on ? "checkmark.circle.fill" : "circle"} size={22} color={on ? c.accent : c.textTertiary} />
    </Pressable>
  );
}
