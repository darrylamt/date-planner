import { Redirect, useLocalSearchParams } from "expo-router";

/** A shared event link (/e/<id>, universal link) opens the event's page. */
export default function SharedEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/event/${id}`} />;
}
