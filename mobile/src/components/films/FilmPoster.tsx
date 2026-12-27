import { View, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { useTheme } from "../../lib/useTheme";

/**
 * A film's poster, whole: two by three, as every poster is drawn. A film
 * with no picture on file shows its name on a plain card rather than a gap.
 */
export function FilmPoster({ uri, title, width, corner = 16, style }: { uri: string | null; title: string; width: number; corner?: number; style?: ViewStyle }) {
  const c = useTheme();
  const height = Math.round(width * 1.5);
  return (
    <View
      style={[
        { width, height, borderRadius: corner, overflow: "hidden", backgroundColor: c.backgroundSelected, alignItems: "center", justifyContent: "center" },
        style,
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width, height }} contentFit="cover" transition={200} accessibilityLabel={`${title}, the poster`} />
      ) : (
        <>
          <Symbol name="film" size={Math.min(28, width / 3)} color={c.textTertiary} />
          {width >= 120 ? (
            <Text variant="footnote" tone="secondary" weight="600" center numberOfLines={3} style={{ marginTop: 8, paddingHorizontal: 10 }}>
              {title}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}
