import { waitingOnPrice } from "./budget";

/**
 * Whether an upcoming event can go into a plan, and if not, why not: Admin →
 * Events without plans (owner, 18 Dec 2026: "add a section in admin for
 * events without plans"), and the badge on its link (adminCounts.ts).
 *
 * The reasons follow what the shortlist and the planner do with an event:
 * - With no venue there is nowhere to send anybody, no menu and no pin
 *   (planner.ts, the anchor), so the event is never placed.
 * - A venue switched off, or a place to stay, never reaches the shortlist
 *   (matching.ts), and its events go with it.
 * - A ticket price makes its venue plannable by itself (matching.ts,
 *   pricedByDoor). With no ticket price the venue needs a price of its own,
 *   a menu or a per-head figure (budget.ts, waitingOnPrice, the Unpriced
 *   venues rule); without one the event is withheld with its venue.
 * - With no ticket price at a priced venue, a plan can still use it, priced
 *   from the venue's menu alone, but a night of events skips it
 *   (eventNight.ts: unpriced events stay out). Listed, not counted.
 */
export type EventPlanReason = "no_venue" | "venue_closed" | "venue_stay" | "no_price" | "no_ticket" | "ok";

export const EVENT_PLAN_REASONS: Record<EventPlanReason, { label: string; detail: string; blocks: boolean }> = {
  no_venue: {
    label: "No venue",
    detail: "The planner only places events at a venue in the catalogue. Choose it below.",
    blocks: true,
  },
  venue_closed: {
    label: "Venue switched off",
    detail: "Its venue is switched off, so no plan sees it. Check the venue is still open.",
    blocks: true,
  },
  venue_stay: {
    label: "At a place to stay",
    detail: "Hotels and guesthouses are for Trips, never an outing stop. Move it to the venue the night is really at.",
    blocks: true,
  },
  no_price: {
    label: "No price",
    detail: "No ticket price, and its venue has no menu to price the stop from. Add the ticket price.",
    blocks: true,
  },
  no_ticket: {
    label: "No ticket price",
    detail: "Plans can use it, priced from the venue's menu only, but a night of events leaves it out. Add the ticket price.",
    blocks: false,
  },
  ok: { label: "Can go into plans", detail: "", blocks: false },
};

export interface StatusVenue {
  id: string;
  type?: string | null;
  is_active?: boolean | null;
  is_free?: boolean | null;
  business_status?: string | null;
  avg_cost_per_person_ghs?: number | null;
  price_source?: string | null;
  entry_fee_ghs?: number | null;
  menu_shared_from?: string | null;
}

/**
 * Why this event cannot go into a plan, or "ok".
 *
 * hasMenu: whether a venue id holds menu items. Asked through the share, so a
 * branch priced from another branch's menu counts as priced, as it does in
 * the shortlist and on the Unpriced page.
 */
export function eventPlanReason(
  e: { venue_id: string | null; cost_ghs: number | null },
  venue: StatusVenue | null | undefined,
  hasMenu: (venueId: string) => boolean
): EventPlanReason {
  // A venue id that no longer matches a row is the same as none.
  if (!e.venue_id || !venue) return "no_venue";
  if (!venue.is_active) return "venue_closed";
  if (venue.type === "stay") return "venue_stay";
  if (e.cost_ghs != null) return "ok";
  return waitingOnPrice(venue, hasMenu(venue.menu_shared_from || venue.id)) ? "no_price" : "no_ticket";
}

/** How far ahead the page and its badge look. */
export const EVENT_PLAN_DAYS = 30;

/**
 * Repeating: the same title at the same venue on three or more dates in
 * the rows given, the rule the shortlist uses (matching.ts, markRecurring).
 */
export function repeatingKeys(events: { venue_id: string | null; title: string; event_date: string }[]): Set<string> {
  const dates = new Map<string, Set<string>>();
  for (const e of events) {
    if (!e.venue_id) continue;
    const k = repeatKey(e);
    (dates.get(k) ?? dates.set(k, new Set()).get(k)!).add(e.event_date);
  }
  return new Set([...dates].filter(([, d]) => d.size >= 3).map(([k]) => k));
}

export const repeatKey = (e: { venue_id: string | null; title: string }) => `${e.venue_id}|${e.title.trim().toLowerCase()}`;
