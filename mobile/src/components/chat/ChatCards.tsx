import { Linking, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Symbol } from "../Symbol";
import { GUTTER, HAIRLINE, radius, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { startNewPlan } from "../../lib/startPlan";
import { filmSlugOf } from "../../lib/films";
import type { ChatCard } from "../../lib/types";
import { TicketMark, ticketBrand, type TicketBrand } from "../GaderinMark";

/*
 * The places, events and films Durobot named, as a row of cards under its
 * reply (the server's chat/cards.ts; owner, 31 Oct 2026). The picture, where
 * and when, the price, and the next thing to do, instead of a bulleted list
 * of the same facts.
 */
const WIDTH = 236;

/** An hour and a half before something starts, so there is time to eat or get there first. */
function before(start: string | null): string | undefined {
  const m = start?.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  const at = Math.max(10 * 60, Number(m[1]) * 60 + Number(m[2]) - 90);
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
}

export function ChatCards({ cards, inset }: { cards: ChatCard[]; inset: number }) {
  if (!cards.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={cards.every((x) => x.kind === "fact") ? WIDTH + 40 + space.sm : WIDTH + space.sm}
      snapToAlignment="start"
      // Out to the screen's edge, so the row scrolls under it rather than stopping short.
      style={{ marginHorizontal: -GUTTER, marginTop: space.xs, marginBottom: space.md }}
      contentContainerStyle={{ paddingLeft: GUTTER + inset, paddingRight: GUTTER, gap: space.sm }}
    >
      {cards.map((card, i) => (
        <Card key={`${card.kind}:${card.title}:${i}`} card={card} />
      ))}
    </ScrollView>
  );
}

/** One card on its own, held in a message somebody sent to their group. */
export function SentCard({ card, onLongPress }: { card: ChatCard; onLongPress: () => void }) {
  return <Card card={card} onLongPress={onLongPress} />;
}

/** A guide fact's topic: its label and icon (cards.ts factCard; 13 Nov 2026). */
const TOPIC: Record<string, { label: string; icon: string }> = {
  emergency: { label: "EMERGENCY", icon: "phone.fill" },
  safety: { label: "SAFETY", icon: "shield.lefthalf.filled" },
  getting_around: { label: "GETTING AROUND", icon: "car.fill" },
  entry: { label: "VISAS AND ENTRY", icon: "airplane" },
  health: { label: "HEALTH", icon: "cross.case.fill" },
  law: { label: "THE LAW", icon: "building.columns.fill" },
  money: { label: "MONEY", icon: "banknote.fill" },
  costs: { label: "WHAT THINGS COST", icon: "tag.fill" },
  phones: { label: "PHONES", icon: "simcard.fill" },
  seasons: { label: "SEASONS", icon: "cloud.sun.fill" },
  december: { label: "DECEMBER", icon: "sparkles" },
};

function FactCard({ card }: { card: ChatCard }) {
  const c = useTheme();
  const t = TOPIC[card.topic ?? ""] ?? { label: "GOOD TO KNOW", icon: "info.circle.fill" };
  const urgent = card.topic === "emergency" || card.topic === "safety";
  const tap = (fn: () => void) => () => {
    void Haptics.selectionAsync();
    fn();
  };
  const actions: { label: string; icon: string; onPress: () => void }[] = [
    ...(card.phones ?? []).map((n) => ({ label: `Call ${n}`, icon: "phone.fill", onPress: () => void Linking.openURL(`tel:${n.replace(/\s+/g, "")}`) })),
    ...(card.link ? [{ label: "Source", icon: "doc.text", onPress: () => void Linking.openURL(card.link!) }] : []),
  ].slice(0, 3);
  return (
    <View
      accessibilityLabel={[t.label, card.title, card.detail, card.subtitle].filter(Boolean).join(", ")}
      style={{ width: WIDTH + 40, borderRadius: radius.card, overflow: "hidden", backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: urgent ? c.accent : c.backgroundSunken }}>
        <Symbol name={t.icon as never} size={16} color={urgent ? c.textOnBrand : c.accent} weight="semibold" />
        <Text variant="caption1" weight="700" style={{ letterSpacing: 0.5, color: urgent ? c.textOnBrand : c.accent }}>
          {t.label}
        </Text>
      </View>
      <View style={{ padding: space.md, gap: 4, flex: 1 }}>
        <Text variant="headline" numberOfLines={2}>
          {card.title}
        </Text>
        {card.detail ? (
          <Text variant="footnote" numberOfLines={6}>
            {card.detail}
          </Text>
        ) : null}
        {card.subtitle ? (
          <Text variant="caption1" tone="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
            {card.subtitle}
          </Text>
        ) : null}
        {actions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginTop: space.sm }}>
            {actions.map((a, i) => (
              <Pressable
                key={a.label}
                onPress={tap(a.onPress)}
                accessibilityRole="button"
                accessibilityLabel={`${a.label}: ${card.title}`}
                hitSlop={4}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: space.sm + 2,
                  height: 32,
                  borderRadius: radius.pill,
                  backgroundColor: i === 0 ? c.accent : c.backgroundSelected,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Symbol name={a.icon as never} size={12} color={i === 0 ? c.textOnBrand : c.text} weight="semibold" />
                <Text variant="footnote" weight="700" style={{ color: i === 0 ? c.textOnBrand : c.text }}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Card({ card, onLongPress }: { card: ChatCard; onLongPress?: () => void }) {
  const c = useTheme();
  if (card.kind === "fact") return <FactCard card={card} />;
  const tap = (fn: () => void) => () => {
    void Haptics.selectionAsync();
    fn();
  };
  const openVenue = card.venue_id ? () => router.push(`/venue/${card.venue_id}`) : null;
  // An event card opens the event, not the place it is at (owner, 26 Nov 2026).
  const openEvent = card.event_id ? () => router.push(`/event/${card.event_id}`) : null;
  // And a film card opens the film (26 Dec 2026): every time it is on, and a plan round one of them.
  const filmSlug = card.kind === "film" ? (card.film_slug ?? filmSlugOf(card.link)) : null;
  const directions = () =>
    void Linking.openURL(
      card.lat != null && card.lng != null
        ? `https://maps.apple.com/?q=${encodeURIComponent(card.title)}&ll=${card.lat},${card.lng}`
        : `https://maps.apple.com/?q=${encodeURIComponent(`${card.title} ${card.subtitle} Accra`)}`
    );
  const planAround =
    card.date && card.kind !== "film"
      ? () =>
          void startNewPlan(undefined, "chat", {
            date: card.date!,
            ...(before(card.start) ? { start: before(card.start) } : {}),
            // The event goes in the plan, not only its date (owner, 26 Nov 2026).
            ...(card.event_id ? { eventId: card.event_id } : {}),
          })
      : null;

  // Two at most: the thing most people want next, then the other one.
  const actions: { label: string; icon: string; onPress: () => void; brand?: TicketBrand | null }[] = [];
  if (card.kind === "venue") {
    if (openVenue) actions.push({ label: "View", icon: "building.2", onPress: openVenue });
    actions.push({ label: "Directions", icon: "map", onPress: directions });
  } else if (card.kind === "event") {
    if (planAround) actions.push({ label: "Plan around it", icon: "sparkles", onPress: planAround });
    if (openEvent) actions.push({ label: "Details", icon: "info.circle", onPress: openEvent });
    else if (openVenue) actions.push({ label: "The place", icon: "building.2", onPress: openVenue });
    else if (card.link) actions.push({ label: "Tickets", icon: "ticket", brand: ticketBrand(card.link), onPress: () => void Linking.openURL(card.link!) });
  } else {
    if (filmSlug) actions.push({ label: "See the film", icon: "film", onPress: () => router.push(`/film/${filmSlug}`) });
    else if (card.link) actions.push({ label: "Showtimes", icon: "ticket", onPress: () => void Linking.openURL(card.link!) });
    if (openVenue) actions.push({ label: "The cinema", icon: "building.2", onPress: openVenue });
  }
  // Tapping the card itself: an event's own page when there is one; otherwise the first action.
  const main = card.kind === "event" && openEvent ? { onPress: openEvent } : actions[0];

  return (
    <Pressable
      onPress={main ? tap(main.onPress) : undefined}
      onLongPress={onLongPress}
      delayLongPress={280}
      accessibilityRole="button"
      accessibilityLabel={[card.title, card.subtitle, card.detail].filter(Boolean).join(", ")}
      style={({ pressed }) => ({
        width: WIDTH,
        borderRadius: radius.card,
        overflow: "hidden",
        backgroundColor: c.backgroundElement,
        borderWidth: HAIRLINE,
        borderColor: c.border,
        opacity: pressed ? 0.88 : 1,
      })}
    >
      {card.image_url ? (
        <Image
          source={{ uri: card.image_url }}
          style={{ width: "100%", height: card.kind === "film" ? 150 : 120, backgroundColor: c.backgroundSunken }}
          contentFit="cover"
          transition={150}
        />
      ) : (
        <View style={{ height: 72, alignItems: "center", justifyContent: "center", backgroundColor: c.backgroundSunken }}>
          <Symbol name={card.kind === "film" ? "film" : card.kind === "event" ? "ticket" : "fork.knife"} size={26} color={c.textTertiary} />
        </View>
      )}
      <View style={{ padding: space.md, gap: 2, flex: 1 }}>
        <Text variant="caption1" tone="tint" weight="700" style={{ letterSpacing: 0.5 }}>
          {card.kind === "venue" ? "PLACE" : card.kind === "event" ? (card.activity ? "ACTIVITY" : "EVENT") : "FILM"}
        </Text>
        <Text variant="headline" numberOfLines={2}>
          {card.title}
        </Text>
        {card.subtitle ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {card.subtitle}
          </Text>
        ) : null}
        {card.detail ? (
          <Text variant="footnote" numberOfLines={2} style={{ marginTop: 2 }}>
            {card.detail}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", gap: space.xs, marginTop: space.sm }}>
          {actions.map((a, i) => (
            <Pressable
              key={a.label}
              onPress={tap(a.onPress)}
              accessibilityRole="button"
              accessibilityLabel={`${a.label}: ${card.title}`}
              hitSlop={4}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: space.sm + 2,
                height: 32,
                borderRadius: radius.pill,
                backgroundColor: i === 0 ? c.accent : c.backgroundSelected,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              {a.brand ? <TicketMark brand={a.brand} size={14} /> : <Symbol name={a.icon as never} size={12} color={i === 0 ? c.textOnBrand : c.text} weight="semibold" />}
              <Text variant="footnote" weight="700" style={{ color: i === 0 ? c.textOnBrand : c.text }}>
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Pressable>
  );
}
