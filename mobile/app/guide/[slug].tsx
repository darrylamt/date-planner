import { Redirect, useLocalSearchParams } from "expo-router";

/** A shared day-trip guide link (/guide/<slug>, universal link) opens the guide. */
export default function SharedGuide() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <Redirect href={`/trip/guide/${slug}`} />;
}
