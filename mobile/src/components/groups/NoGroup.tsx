import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../Text";
import { Button } from "../Button";
import { GUTTER, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useAuth } from "../../lib/useAuth";
import { reopenRoom, rereadRoom, type RoomState } from "../../lib/roomLive";

/** Where a group would be while there is none to show: still coming, not theirs, or not read. Each with the one thing that helps. */
export function NoGroup({ id, status, why }: { id: string; status: RoomState["status"]; why: string | null }) {
  const c = useTheme();
  const { session } = useAuth();
  const token = session?.access_token ?? null;
  const tried = useRef(token);
  useEffect(() => {
    // Back from signing in, to this same screen. By the sign-in changing and nothing else, so one that is refused is not tried for ever.
    if (token && token !== tried.current && status === "signed_out") reopenRoom(id);
    tried.current = token;
  }, [token, status, id]);

  const [title, text, button, onPress]: [string, string, string, () => void] =
    status === "gone"
      ? ["You're not in this group", "It may have been deleted, or you're no longer in it. A friend who is can send you the link.", "Back to Home", () => router.dismissTo("/")]
      : status === "signed_out"
        ? ["Sign in to open this group", "A group knows who is in it, so it needs your account.", "Sign in", () => router.push("/login")]
        : ["That didn't load", why ?? "Try again in a moment.", "Try again", () => void rereadRoom(id)];

  return (
    <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", paddingHorizontal: GUTTER, gap: space.lg }}>
      {status === "loading" || status === "ready" ? (
        <ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading the group" />
      ) : (
        <>
          <Text variant="title3" center>
            {title}
          </Text>
          <Text variant="body" tone="secondary" center>
            {text}
          </Text>
          <Button title={button} size="medium" style={{ alignSelf: "center" }} onPress={onPress} />
        </>
      )}
    </View>
  );
}
