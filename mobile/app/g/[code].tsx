import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "../../src/components/Text";
import { Field } from "../../src/components/Field";
import { ActionBar, Button } from "../../src/components/Button";
import { Agreement } from "../../src/components/groups/Agreement";
import { GroupMark } from "../../src/components/groups/Face";
import { homeBackOption } from "../../src/components/HomeBack";
import { Display } from "../../src/components/look";
import { GUTTER, space } from "../../src/theme";
import { useTheme } from "../../src/lib/useTheme";
import { useAuth } from "../../src/lib/useAuth";
import { registerForPush } from "../../src/lib/push";
import { refreshGroups } from "../../src/lib/groupList";
import { dayWords, fetchInvitation, joinGroup, peopleCount, type Invitation } from "../../src/lib/rooms";

/** Why the way in is shut, in words that say what would open it. */
const SHUT: Record<NonNullable<Invitation["blocked"]>, string> = {
  archived: "This group is archived. Ask whoever sent the link to bring it back.",
  unpaid: "Nobody is paying for this group just now, so nobody can join. Ask whoever sent the link.",
  full: "This group is full. Ask whoever runs it to make room.",
};

/**
 * An invitation (/g/<code>), opened from its link. Joining is free and needs
 * a real account, because the group has to know who is in it; somebody
 * signed out signs in first and comes back to this same screen.
 */
export default function JoinGroup() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { session, loading: authLoading, anonymous } = useAuth();
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The link leads nowhere, so asking again would only say so again. */
  const [dead, setDead] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const account = Boolean(session) && !anonymous;

  const load = useCallback(async () => {
    setError(null);
    const r = await fetchInvitation(code);
    if (!r.ok) {
      setDead(r.reason === "no_room");
      return setError(r.message);
    }
    // In it already: straight to the conversation.
    if (r.room) return router.replace(`/group/${r.room}`);
    setInvite(r);
  }, [code]);

  useEffect(() => {
    // Asked again once they are signed in, because being in it already depends on who they are.
    if (!authLoading) void load();
  }, [authLoading, account, load]);

  async function join() {
    if (!invite || busy) return;
    if (!account) return router.push("/login");
    if (invite.needsName && !name.trim()) return setError("Tell the group your name first.");
    setBusy(true);
    setError(null);
    const r = await joinGroup(code, invite.needsName ? name.trim() : undefined);
    setBusy(false);
    if (!r.ok) {
      if (r.reason === "name") {
        setInvite({ ...invite, needsName: true });
        return setError("Tell the group your name first.");
      }
      return setError(r.message);
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void refreshGroups({ force: true });
    void registerForPush();
    router.replace(`/group/${r.id}`);
  }

  const shut = invite?.blocked ? SHUT[invite.blocked] : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: "", ...homeBackOption() }} />
      {!invite ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: GUTTER, gap: space.lg }}>
          {error ? (
            <>
              <Text variant="title3" center>
                That link didn&apos;t open
              </Text>
              <Text variant="body" tone="secondary" center>
                {error}
              </Text>
              {dead ? null : <Button title="Try again" size="medium" style={{ alignSelf: "center" }} onPress={() => void load()} />}
              <Button title="Go to Home" size="medium" kind={dead ? "filled" : "plain"} style={{ alignSelf: "center" }} onPress={() => router.replace("/")} />
            </>
          ) : (
            <ActivityIndicator color={c.textSecondary} />
          )}
        </View>
      ) : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: space.lg, paddingBottom: space.xl, gap: space.xl }} keyboardShouldPersistTaps="handled">
            <View style={{ alignItems: "center", gap: space.md }}>
              <GroupMark id={invite.group.mark ?? invite.group.name} name={invite.group.name} size={76} />
              <Text variant="footnote" weight="700" tone="tint" style={{ letterSpacing: 0.8 }}>
                YOU&apos;RE INVITED
              </Text>
              <Display size={34} weight="800" center>
                {invite.group.name}
              </Display>
              <Text variant="body" tone="secondary" center>
                {[peopleCount(invite.group.people), invite.group.lifespan === "temporary" ? (invite.group.event_date ? dayWords(invite.group.event_date) : "One outing") : null].filter(Boolean).join(" · ")}
              </Text>
            </View>
            {shut ? (
              <Text variant="body" center>
                {shut}
              </Text>
            ) : (
              <>
                {invite.needsName && account ? (
                  <Field
                    label="Your name, as the group will see it"
                    value={name}
                    onChangeText={(t) => setName(t.slice(0, 40))}
                    placeholder="Ama"
                    autoCapitalize="words"
                    autoComplete="name-given"
                    returnKeyType="done"
                    onSubmitEditing={() => void join()}
                  />
                ) : null}
                <Agreement verb="join" />
              </>
            )}
            {error ? (
              <Text variant="footnote" tone="red" center>
                {error}
              </Text>
            ) : null}
          </ScrollView>
          <ActionBar>
            {shut ? (
              <Button title="Go to Home" kind="gray" onPress={() => router.replace("/")} />
            ) : (
              <>
                <Button title={account ? "Join, it's free" : "Sign in to join, free"} onPress={() => void join()} loading={busy} />
                <Text variant="caption1" tone="tertiary" center>
                  Free to join. Nothing to pay, now or later.
                </Text>
              </>
            )}
          </ActionBar>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
