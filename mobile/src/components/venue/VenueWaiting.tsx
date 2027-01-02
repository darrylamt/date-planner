import type { ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../look";
import { closeOrHome } from "../HomeBack";
import { Bone, Skeleton } from "../Skeleton";
import { Symbol } from "../Symbol";
import { EDGE } from "./VenueTop";
import { useLook } from "../../lib/appearance";

/*
 * A place's page with nothing on it yet, or for good. It has no header of its
 * own (_layout.tsx), so each of these has a way back.
 */

export function WithBack({ children }: { children: ReactNode }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: look.colors.background }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={router.canGoBack() ? "Back" : "Home"}
        onPress={closeOrHome}
        style={({ pressed }) => ({ position: "absolute", zIndex: 2, left: 6, top: insets.top - 3, width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.55 : 1 })}
      >
        <Symbol name="chevron.left" size={21} weight="medium" color={look.colors.text} />
      </Pressable>
      {children}
    </View>
  );
}

/** In the shape of what is coming: the photo with its words at the foot of it, then the menu. */
export function VenueComing() {
  const look = useLook();
  const { height } = useWindowDimensions();
  const c = look.colors;
  return (
    <WithBack>
      <Skeleton style={{ flex: 1 }}>
        <View style={{ height: Math.round(height * 0.66), backgroundColor: c.backgroundElement, justifyContent: "flex-end", paddingHorizontal: EDGE, paddingBottom: 24 }}>
          <Bone w={130} h={14} />
          <Bone w="74%" h={44} r={12} style={{ marginTop: 14 }} />
          <Bone w={220} h={14} style={{ marginTop: 20 }} />
          <View style={{ flexDirection: "row", gap: 10, marginTop: 22 }}>
            <Bone h={54} r={27} style={{ flexShrink: 1 }} />
            <Bone w={54} h={54} r={27} />
            <Bone w={54} h={54} r={27} />
          </View>
        </View>
        <View style={{ paddingHorizontal: EDGE, paddingTop: 30, gap: 24 }}>
          <Bone w={96} h={24} r={8} />
          <Bone w="52%" h={17} />
          <Bone w="64%" h={17} />
          <Bone w="46%" h={17} />
        </View>
      </Skeleton>
    </WithBack>
  );
}

/** It is not there, or could not be read, which are different things to be told. */
export function VenueMissing({ onRetry }: { /** Given when it could not be read. */ onRetry?: () => void }) {
  const c = useLook().colors;
  return (
    <WithBack>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 36, gap: 10 }}>
        <Body size={17} weight="600" center>
          {onRetry ? "This page didn't load" : "We couldn't find this place"}
        </Body>
        <Body size={15} tone="secondary" center>
          {onRetry ? "Check your connection and try again." : "It may have closed, or been taken down."}
        </Body>
        {onRetry ? (
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={10} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
            <Body size={16} weight="700" color={c.accent}>
              Try again
            </Body>
          </Pressable>
        ) : null}
      </View>
    </WithBack>
  );
}
