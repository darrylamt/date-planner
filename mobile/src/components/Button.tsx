import { ActivityIndicator, Pressable, View, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "./Text";
import { Symbol } from "./Symbol";
import { radius, space } from "../theme";
import { useTheme } from "../lib/useTheme";
import { useLook } from "../lib/appearance";
import { FESTIVE, useSeason } from "../lib/season";
import { useBurst } from "./Burst";
import type { SymbolViewProps } from "expo-symbols";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Kind = "filled" | "tinted" | "gray" | "plain" | "destructive";
type Size = "large" | "medium" | "small";

export interface ButtonProps {
  title: string;
  onPress: () => void;
  kind?: Kind;
  size?: Size;
  icon?: SymbolViewProps["name"];
  /** A mark of its own in place of the icon (Gaderin's, on its tickets). */
  leading?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  /** Fill the parent's width. Large buttons do this by default. */
  block?: boolean;
  style?: ViewStyle;
}

const HEIGHT: Record<Size, number> = { large: 56, medium: 44, small: 34 };

/** iOS button styles: filled, tinted, gray, plain, matching HIG naming. */
export function Button({
  title,
  onPress,
  kind = "filled",
  size = "large",
  icon,
  leading,
  disabled,
  loading,
  block,
  style,
}: ButtonProps) {
  const c = useTheme();
  const look = useLook();
  const { season } = useSeason();
  const burst = useBurst();
  const inert = disabled || loading;

  /*
   * The look's pills (redesign, 2 Nov 2026): filled is the look's main
   * colour, tinted a soft tile, gray an outline. Plain and destructive stay
   * words.
   */
  const bg =
    kind === "filled"
      ? inert
        ? c.backgroundSelected
        : look.primary
      : kind === "tinted"
        ? look.tile
        : "transparent";

  const fg =
    kind === "filled"
      ? inert
        ? c.textTertiary
        : look.onPrimary
      : kind === "destructive"
        ? c.danger
        : inert
          ? c.textTertiary
          : kind === "gray" || kind === "tinted"
            ? c.text
            : c.accent;
  const outline = kind === "gray";

  const isBlock = block ?? size === "large";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inert, busy: !!loading }}
      disabled={inert}
      onPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // At Christmas the main buttons throw a few sweets and gifts from the finger.
        if (season === "christmas" && kind === "filled") burst(e.nativeEvent.pageX, e.nativeEvent.pageY, FESTIVE, 5);
        onPress();
      }}
      style={({ pressed }) => [
        {
          height: HEIGHT[size],
          borderRadius: kind === "plain" || kind === "destructive" ? 0 : HEIGHT[size] / 2,
          backgroundColor: bg,
          borderWidth: outline ? 1 : 0,
          borderColor: look.tileEdge,
          paddingHorizontal: kind === "plain" || kind === "destructive" ? 0 : space.lg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space.sm,
          alignSelf: isBlock ? "stretch" : "flex-start",
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {leading ?? (icon ? <Symbol name={icon} size={size === "small" ? 14 : 17} color={fg} weight="semibold" /> : null)}
          <Text
            variant={size === "small" ? "subheadline" : "body"}
            weight="700"
            style={{ color: fg }}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Bottom action bar that floats above the home indicator. */
/**
 * The bar of buttons pinned to the bottom of a screen.
 *
 * It applies the home-indicator inset itself. It used to leave that to each
 * caller, and the itinerary screen forgot, so Save & share and Email sat in
 * the very bottom of the glass where the swipe-up gesture lives. A layout rule
 * that every caller must remember is a layout rule that will be forgotten.
 */
export function ActionBar({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          paddingHorizontal: space.lg,
          paddingTop: space.md,
          // A phone with no home indicator still needs the buttons off the edge.
          paddingBottom: Math.max(insets.bottom, space.lg),
          gap: space.sm,
          borderTopWidth: 0.5,
          borderTopColor: c.border,
          backgroundColor: c.background,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
