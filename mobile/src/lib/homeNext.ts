import AsyncStorage from "@react-native-async-storage/async-storage";
import { plansBetween } from "./data";
import { dayOf } from "./homePlan";
import { stopTimes } from "./nightClock";
import { supabase } from "./supabase";

/*
 * A saved plan for today or tomorrow comes first on Home (1 Jan 2027): the
 * photo is then of where they are going next, and the button opens the plan.
 *
 * Kept on the phone, so it is there as the app opens and with no connection,
 * under the account it belongs to: signed in as somebody else, or as nobody,
 * it is thrown away and never shown.
 */
export interface NextStop {
  /** When they get there and when they leave, in thousandths of a second. */
  arrive: number;
  leave: number;
  time: string;
  name: string;
  venue: string;
  image: string | null;
}
export interface NextPlan {
  slug: string;
  date: string;
  stops: NextStop[];
}

const KEY = "duro.home.next.v1";
/** A day past midnight is still the night before. */
const DAY = 86_400_000;

async function whose(): Promise<string | null> {
  const user = (await supabase.auth.getSession().catch(() => null))?.data.session?.user;
  return user && !user.is_anonymous ? user.id : null;
}

const keep = (me: string, plans: NextPlan[]) => void AsyncStorage.setItem(KEY, JSON.stringify({ me, plans })).catch(() => undefined);

/** What was known last time, read from the phone. */
export async function nextKept(): Promise<NextPlan[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const kept = JSON.parse(raw) as { me: string; plans: NextPlan[] };
    if (kept.me === (await whose()) && Array.isArray(kept.plans)) return kept.plans;
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Nothing kept that this version can read.
  }
  return [];
}

/** Their plans for last night, today and tomorrow. Out of reach, what was known stands: null. */
export async function nextPlans(now: Date = new Date()): Promise<NextPlan[] | null> {
  const me = await whose();
  if (!me) {
    void AsyncStorage.removeItem(KEY).catch(() => undefined);
    return [];
  }
  const rows = await plansBetween(dayOf(new Date(now.getTime() - DAY)), dayOf(new Date(now.getTime() + DAY))).catch(() => null);
  if (!rows) return null;
  const plans = rows.flatMap((p): NextPlan[] => {
    const times = stopTimes(p.inputs, p.itinerary);
    if (!times || !p.share_slug) return [];
    return [
      {
        slug: p.share_slug,
        date: p.inputs.date,
        stops: times.map((t) => {
          const s = p.itinerary.stops[t.index];
          return { arrive: t.arrive, leave: t.leave, time: t.time, name: s.name, venue: s.venue_id, image: s.image_url };
        }),
      },
    ];
  });
  keep(me, plans);
  return plans;
}

/** The soonest one not over yet, the stop they are at or on the way to, and the one whose photo stands for it: that one's, or another's when it has none. */
export function nextUp(plans: NextPlan[], now: Date): { plan: NextPlan; stop: NextStop; pictured: NextStop | null; word: "Tonight" | "Today" | "Tomorrow" } | null {
  const at = now.getTime();
  const plan = plans
    .filter((p) => p.stops.length && p.stops[p.stops.length - 1].leave > at)
    .sort((a, b) => a.stops[0].arrive - b.stops[0].arrive)[0];
  if (!plan) return null;
  const stop = plan.stops.find((s) => s.leave > at) ?? plan.stops[0];
  const pictured = stop.image ? stop : (plan.stops.find((s) => s.image && s.leave > at) ?? plan.stops.find((s) => s.image) ?? null);
  const start = new Date(plan.stops[0].arrive);
  const word = dayOf(start) > dayOf(now) ? "Tomorrow" : start.getHours() >= 17 ? "Tonight" : "Today";
  return { plan, stop, pictured, word };
}
