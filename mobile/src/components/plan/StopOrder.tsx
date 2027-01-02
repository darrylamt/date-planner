import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Body } from "../look";
import { Symbol } from "../Symbol";
import { Line } from "../profile/Lines";
import { EDGE } from "../venue/VenueTop";
import { QtyStepper } from "./QtyStepper";
import { useLook } from "../../lib/appearance";
import { ghs } from "../../lib/format";
import { calmName } from "../../lib/menuKinds";
import { track } from "../../lib/signals";
import { staySays, type StopFacts } from "../../lib/stopFacts";
import { HAIRLINE } from "../../theme";
import type { ItineraryOrder, ItineraryStop } from "../../lib/types";

/*
 * Under a stop's photo: why it is in the plan, what is being ordered and what
 * that comes to, and the way into the menu. Lines on the page, where they
 * were a card inside a card.
 */
export function StopOrder({ stop, facts, planKey, occasion, onOrders, onMenu }: { stop: ItineraryStop; facts: StopFacts; planKey?: string; occasion?: string; onOrders: (orders: ItineraryOrder[]) => void; onMenu: (which: "all" | "activity") => void }) {
  const c = useLook().colors;
  // One note at a time: it is an answer to "what is that", and every answer at once is a menu again.
  const [note, setNote] = useState<number | null>(null);
  const charges = (stop.charges ?? []).filter((ch) => ch.ghs > 0);
  const stay = staySays(stop.duration_mins);
  const more = stop.event?.description?.trim();

  /** Down to nothing takes the line away. */
  function change(at: number, delta: number) {
    const line = stop.orders[at];
    // One more of a dish says they want it; taking it off says the opposite (taste, on the server).
    if (line && delta > 0) track("dish_added", stop.venue_id, { item: line.item, planKey, occasion });
    if (line && delta < 0 && line.qty <= 1) track("dish_removed", stop.venue_id, { item: line.item, planKey, occasion });
    onOrders(
      stop.orders.flatMap((o, i) => {
        if (i !== at) return [o];
        const qty = o.qty + delta;
        return qty >= 1 ? [{ ...o, qty, price_ghs: Math.round((o.qty > 0 ? o.price_ghs / o.qty : o.price_ghs) * qty) }] : [];
      })
    );
  }

  return (
    <View style={{ paddingTop: 20, paddingBottom: 34 }}>
      {facts.reason ? (
        <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE, lineHeight: 23, marginBottom: 20 }}>
          {facts.reason}
        </Body>
      ) : null}
      {more && more !== facts.reason ? (
        <Body size={16} tone="secondary" style={{ paddingHorizontal: EDGE, lineHeight: 23, marginBottom: 20 }}>
          {more}
        </Body>
      ) : null}

      {stop.orders.map((o, i) => {
        const name = calmName(o.item);
        const open = note === i;
        return (
          <View key={`${o.item}-${i}`} style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, paddingVertical: 13, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Pressable
              disabled={!o.note}
              accessibilityRole={o.note ? "button" : "text"}
              accessibilityLabel={`${name}, ${ghs(o.price_ghs)}${o.note ? ". What it is" : ""}`}
              accessibilityState={o.note ? { expanded: open } : undefined}
              onPress={() => {
                void Haptics.selectionAsync();
                setNote(open ? null : i);
              }}
              style={{ flex: 1 }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Body size={17} weight="600" style={{ lineHeight: 22, flexShrink: 1 }}>
                  {name}
                </Body>
                {/* Kitchens name dishes for regulars, and the note is the only place a plan can say what one is. */}
                {o.note ? <Symbol name={open ? "chevron.up.circle" : "info.circle"} size={15} color={c.textTertiary} /> : null}
              </View>
              {/* The guess says its own price in its name. */}
              {o.estimate ? null : (
                <Body size={15} tone="secondary" style={{ lineHeight: 20, fontVariant: ["tabular-nums"] }}>
                  {o.price_ghs > 0 ? ghs(o.price_ghs) : "Free"}
                </Body>
              )}
              {o.why ? (
                <Body size={14} weight="600" color={c.accent} style={{ lineHeight: 19 }}>
                  {o.why}
                </Body>
              ) : null}
              {open && o.note ? (
                <Body size={15} tone="secondary" style={{ lineHeight: 21, marginTop: 4 }}>
                  {o.note}
                </Body>
              ) : null}
            </Pressable>
            {facts.editable ? (
              <QtyStepper qty={o.qty} label={name} onChange={(d) => change(i, d)} />
            ) : o.qty > 1 ? (
              <Body size={16} weight="600" tone="secondary">{`× ${o.qty}`}</Body>
            ) : null}
          </View>
        );
      })}

      {/* What the place adds to the bill. It follows the order. */}
      {charges.map((ch) => (
        <View key={ch.label} style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, paddingVertical: 12, flexDirection: "row", gap: 14 }}>
          <Body size={15} tone="secondary" style={{ flex: 1 }}>
            {ch.label}
          </Body>
          <Body size={15} tone="secondary" style={{ fontVariant: ["tabular-nums"] }}>
            {ghs(ch.ghs)}
          </Body>
        </View>
      ))}

      {facts.editable ? (
        <>
          {facts.activity ? <Line icon="figure.bowling" title="What you can do here" onPress={() => onMenu("activity")} /> : null}
          <Line icon="fork.knife" title={facts.activity ? "Food and drinks here" : stop.orders.length ? "See the full menu" : "Choose from the menu"} onPress={() => onMenu("all")} />
        </>
      ) : null}
      {/* What the place does every week that is on while they are there. */}
      {(stop.whats_on ?? []).map((line) => (
        <Line key={line} icon="music.note" title={line} />
      ))}
      {stop.event?.organiser_name ? (
        <View style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, minHeight: 54, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {stop.event.organiser_logo_url ? (
            <Image source={{ uri: stop.event.organiser_logo_url }} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "#FFFFFF" }} contentFit="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Symbol name="person.2.fill" size={20} color={c.accent} />
          )}
          <Body size={16} weight="600" style={{ flex: 1 }}>
            {`Hosted by ${stop.event.organiser_name}`}
          </Body>
        </View>
      ) : null}
      {stay ? <Line icon="clock" title={stay} /> : null}
    </View>
  );
}
