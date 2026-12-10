import type { ReactNode } from "react";
import { Pressable } from "react-native";
import { router } from "expo-router";
import { Symbol } from "./Symbol";
import { Text } from "./Text";
import { useTheme } from "../lib/useTheme";

/**
 * Close a screen, or go Home when there is nothing behind it. A shared link
 * (Open in Duro!, a universal link) opens its screen with nothing under it,
 * so back has nowhere to go and the close button did nothing.
 */
export function closeOrHome() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/**
 * For screens with the native header: a "Home" back button when the screen
 * was opened from a link and has nothing behind it, and the usual back
 * button otherwise.
 */
export function homeBackOption(): { headerLeft?: () => ReactNode } {
  return router.canGoBack() ? {} : { headerLeft: () => <HomeBackButton /> };
}

function HomeBackButton() {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Home"
      hitSlop={10}
      onPress={() => router.replace("/")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <Symbol name="chevron.left" size={17} weight="semibold" color={c.accent} />
      <Text style={{ color: c.accent, fontSize: 17 }}>Home</Text>
    </Pressable>
  );
}
