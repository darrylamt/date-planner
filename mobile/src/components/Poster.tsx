import { useEffect, useRef } from "react";
import { Pressable } from "react-native";
import { Image, useImage } from "expo-image";
import { Rise } from "./motion";

/**
 * A poster, the whole of it, as large as the room it is given allows. An
 * event's date, line-up and price are printed to its edges and a film's name
 * is part of its picture, so none of it may be cut off.
 */
export function Poster({
  uri,
  title,
  wide,
  high,
  onReady,
  onFailed,
  onShape,
  onPress,
}: {
  uri: string;
  title: string;
  wide: number;
  high: number;
  /** It is on the screen, or never will be. */
  onReady?: () => void;
  onFailed: () => void;
  /** How wide it is for its height, which is only known once it has come. */
  onShape?: (shape: number) => void;
  /** Left out where there is nothing to open. */
  onPress?: () => void;
}) {
  // Its corners and its shadow need its own shape.
  const picture = useImage(uri, {
    onError: () => {
      onFailed();
      onReady?.();
    },
  });
  const told = useRef({ onReady, onShape });
  told.current = { onReady, onShape };
  useEffect(() => {
    if (!picture) return;
    told.current.onShape?.(picture.width / picture.height);
    told.current.onReady?.();
  }, [picture]);
  if (!picture) return null;
  const scale = Math.min(wide / picture.width, high / picture.height);
  const shape = { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale), borderRadius: 18 };
  return (
    <Rise distance={8}>
      <Pressable
        disabled={!onPress}
        accessibilityRole={onPress ? "imagebutton" : "image"}
        accessibilityLabel={onPress ? `${title}, poster. Opens it full screen.` : `${title}, poster`}
        onPress={onPress}
        style={[shape, { backgroundColor: "#1A1714", shadowColor: "#000000", shadowOpacity: 0.36, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 12 }]}
      >
        <Image source={picture} style={shape} contentFit="cover" />
      </Pressable>
    </Rise>
  );
}
