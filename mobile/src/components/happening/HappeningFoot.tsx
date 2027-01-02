import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { TicketMark, ticketBrand } from "../GaderinMark";
import { BUTTON, MainButton, RoundAction, type TopAction } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";

/*
 * What can be done about it, always at the foot: an outing planned round it,
 * and its tickets. Where nobody sells any, the way there or a call.
 */

const OVER = 10;
/** How much of the screen it has, with what the phone keeps clear under it. */
export const footHigh = (bottom: number) => OVER + BUTTON + Math.max(bottom + 5, 16);

/** A link to somebody's tickets, said in a word, with the site's own mark (GaderinMark.tsx). */
export interface Tickets {
  url: string;
  /** "Tickets", "Book seats". */
  says: string;
  /** "Get tickets on passa". */
  aloud: string;
}

export function HappeningFoot({ bottom, narrow, main, tickets, onTickets, others }: { bottom: number; narrow: boolean; main: TopAction; tickets: Tickets | null; onTickets: () => void; /** Round ones, where there are no tickets. */ others: TopAction[] }) {
  const look = useLook();
  const c = look.colors;
  const brand = ticketBrand(tickets?.url);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: footHigh(bottom) + 22, justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: Math.max(bottom + 5, 16) }}>
      <LinearGradient pointerEvents="none" colors={[`${c.background}00`, c.background]} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: "row", gap: narrow ? 8 : 10 }}>
        <Share of={1.3}>
          <MainButton action={main} fill={look.primary} ink={look.onPrimary} tight={narrow} />
        </Share>
        {tickets ? (
          <Share of={1}>
            <MainButton
              action={{ key: "tickets", icon: "ticket", label: tickets.says, onPress: onTickets }}
              aloud={tickets.aloud}
              fill={c.backgroundSelected}
              ink={c.text}
              tight={narrow}
              glyph={brand ? <TicketMark brand={brand} size={22} /> : undefined}
            />
          </Share>
        ) : (
          others.slice(0, 2).map((a) => <RoundAction key={a.key} action={a} fill={c.backgroundSelected} ink={c.text} />)
        )}
      </View>
    </View>
  );
}

const Share = ({ of, children }: { of: number; children: ReactNode }) => <View style={{ flex: of, flexDirection: "row" }}>{children}</View>;
