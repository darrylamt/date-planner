import { COVERAGE_KINDS, type AreaCoverage } from "./coverage";
import { OCCASIONS, REACH_FALLBACK_KM } from "./planConstants";
import { haversineKm } from "./transport";

/**
 * What people asked plans for, against what Duro holds there: the sums
 * behind Admin's Plans page, from rows the page has already read. One
 * anonymous row per plan asked for (plan_demand, 0065), with no account and
 * no exact position.
 */
export interface Asked {
  created_at: string;
  source: "areas" | "near" | "anywhere";
  city: string | null;
  area_ids: string[];
  cell_lat: number | null;
  cell_lng: number | null;
  radius_km: number | null;
  occasion: string | null;
  party_size: number | null;
  budget_band: string | null;
  weekday: number | null;
  outcome: "ok" | "reached" | "no_match";
  no_match_reason: string | null;
}
export const ASKED_COLUMNS = "created_at, source, city, area_ids, cell_lat, cell_lng, radius_km, occasion, party_size, budget_band, weekday, outcome, no_match_reason";

/**
 * Filled, but only by going outside the areas asked for. Its own outcome
 * since 0069; before that it was logged as "ok" at the fallback reach, which
 * no answer in the app can produce.
 */
export const wentOutside = (r: Pick<Asked, "outcome" | "source" | "radius_km">) =>
  r.outcome === "reached" || (r.outcome === "ok" && r.source === "areas" && Number(r.radius_km) === REACH_FALLBACK_KM);
/** The same test, for counting in the database. */
export const WENT_OUTSIDE = `outcome.eq.reached,and(outcome.eq.ok,source.eq.areas,radius_km.eq.${REACH_FALLBACK_KM})`;

/**
 * Why a plan said no, in a few words. What people are told carries their own
 * area and budget, so the first 221 refusals came in 123 different sentences,
 * and counting those said nothing.
 */
const WHY: [RegExp, string][] = [
  [/fill the whole (evening|outing|day)/i, "Couldn't fill the outing"],
  [/^We could not fit an? /i, "Spa didn't fit"],
  [/ are closed /i, "Closed at that hour"],
  [/^No events fit/i, "No events then"],
  [/^No \w+ we hold fits/i, "Nowhere for a meeting"],
  [/still adding places|still building|hold enough prices/i, "Too little in that town"],
  [/^We do not have enough/i, "Too few of that kind"],
  [/free places? recorded/i, "Nowhere free"],
];
export const whyNot = (said: string | null) => WHY.find(([is]) => is.test(said ?? ""))?.[1] ?? "Something else";

const OCCASION = new Map<string, string>(OCCASIONS.map((o) => [o.id, o.title]));
export const occasionName = (id: string | null) => OCCASION.get(id ?? "") ?? (id ? id.replace(/_/g, " ") : "Not said");

/** In the order of the money, as demand.ts writes them. */
const BANDS: [string, string][] = [
  ["free", "Free"],
  ["under 300", "Under GHS 300"],
  ["300-600", "GHS 300–600"],
  ["600-1000", "GHS 600–1,000"],
  ["1000-2000", "GHS 1,000–2,000"],
  ["2000+", "GHS 2,000 and up"],
];
export const bandName = (band: string | null) => BANDS.find(([b]) => b === band)?.[1] ?? "Not said";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SOURCE = { anywhere: "Anywhere in town", areas: "Areas they pick", near: "Near them" } as const;
const GROUP: [string, (n: number) => boolean][] = [
  ["Alone", (n) => n === 1],
  ["Two", (n) => n === 2],
  ["3 or 4", (n) => n === 3 || n === 4],
  ["5 or more", (n) => n >= 5],
];

export interface Count {
  label: string;
  n: number;
  of?: number;
}
const tally = (names: string[]): Count[] => {
  const seen = new Map<string, number>();
  for (const name of names) seen.set(name, (seen.get(name) ?? 0) + 1);
  return [...seen].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
};

export interface AreaDemand {
  id: string;
  name: string;
  asked: number;
  unmet: number;
  outside: number;
  held: number;
  waiting: number;
}

export function demandStats(rows: Asked[], coverage: AreaCoverage[], middles: Map<string, { lat: number; lng: number }>) {
  const areas = new Map(coverage.map((c) => [c.id, c]));
  const name = (id: string) => areas.get(id)?.name ?? "?";
  /** "Near me" counts for the area whose middle is closest to that rough square. */
  const closest = new Map<string, string | null>();
  const areaNear = (r: Asked): string | null => {
    if (r.cell_lat == null || r.cell_lng == null) return null;
    const at = { lat: Number(r.cell_lat), lng: Number(r.cell_lng) };
    const key = `${at.lat},${at.lng}`;
    if (!closest.has(key)) {
      let best: { id: string; km: number } | null = null;
      for (const [id, m] of middles) {
        const km = haversineKm(at, m);
        if (!best || km < best.km) best = { id, km };
      }
      closest.set(key, best?.id ?? null);
    }
    return closest.get(key)!;
  };

  const byArea = new Map<string, AreaDemand>();
  for (const r of rows) {
    const near = r.source === "near" ? areaNear(r) : null;
    for (const id of r.source === "areas" ? r.area_ids : near ? [near] : []) {
      const a = byArea.get(id) ?? { id, name: name(id), asked: 0, unmet: 0, outside: 0, held: areas.get(id)?.held ?? 0, waiting: areas.get(id)?.waiting ?? 0 };
      a.asked++;
      if (r.outcome === "no_match") a.unmet++;
      if (wentOutside(r)) a.outside++;
      byArea.set(id, a);
    }
  }

  /*
   * What to add next: every area too thin to fill an outing, or where
   * somebody asked and was not met there, by how much one more place would
   * matter. Demand counts for most once there is some: a plan that found
   * nothing is worth three, one that had to go next door two, any other one.
   * Thinness counts on its own, because an area with nowhere to go after
   * dinner fails people whether or not they have asked yet.
   */
  const next = coverage
    .map((c) => {
      const { asked, unmet, outside } = byArea.get(c.id) ?? { asked: 0, unmet: 0, outside: 0 };
      // What to look for: whatever it has none of, and somewhere to eat when there is barely any.
      const look = COVERAGE_KINDS.filter((k) => c.byKind[k.id] === 0 || (k.id === "eat" && c.byKind.eat < 2));
      // An area that prices alone would fix goes up: nobody has to go and find anything.
      const score = 3 * unmet + 2 * outside + asked + (c.thin ? 3 : 0) + (c.fixedByPricing ? 2 : 0) + look.length;
      return { ...c, asked, unmet, outside, look, score };
    })
    .filter((c) => (c.held > 0 || c.asked > 0) && (c.thin || c.unmet > 0 || c.outside > 0))
    .sort((a, b) => b.score - a.score || a.plannable - b.plannable)
    .slice(0, 12);

  const unmet = rows.filter((r) => r.outcome === "no_match");
  /** How often the answer was no, of everybody who gave this one. */
  const refused = (is: (r: Asked) => boolean, label: string): Count => ({ label, n: unmet.filter(is).length, of: rows.filter(is).length });
  const town = (r: Asked) => r.city || "Accra";
  const where = (r: Asked) => {
    if (r.source === "anywhere") return `Anywhere in ${town(r)}`;
    if (r.source === "near") {
      const id = areaNear(r);
      return id ? `Near ${name(id)}` : "Near them";
    }
    const [one, two, ...more] = r.area_ids.map(name);
    return one ? `${one}${two ? `, ${two}` : ""}${more.length ? ` and ${more.length} more` : ""}` : "?";
  };

  return {
    asked: rows.length,
    unmet: unmet.length,
    outside: rows.filter(wentOutside).length,
    next,
    areas: [...byArea.values()].sort((a, b) => b.asked - a.asked || b.unmet - a.unmet || a.name.localeCompare(b.name)),
    refusals: {
      why: tally(unmet.map((r) => whyNot(r.no_match_reason))),
      budget: BANDS.map(([band, label]) => refused((r) => r.budget_band === band, label)).filter((x) => x.of),
      town: tally(unmet.map(town)).slice(0, 6).map((t) => refused((r) => town(r) === t.label, t.label)),
      list: [...unmet]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((r) => ({
          at: r.created_at,
          where: where(r),
          what: `${occasionName(r.occasion)}${r.party_size ? `, ${r.party_size === 1 ? "alone" : `${r.party_size} people`}` : ""}`,
          budget: bandName(r.budget_band),
          why: whyNot(r.no_match_reason),
          said: r.no_match_reason,
        })),
    },
    choices: {
      where: (["anywhere", "areas", "near"] as const).map((s) => ({ label: SOURCE[s], n: rows.filter((r) => r.source === s).length })),
      occasion: tally(rows.map((r) => occasionName(r.occasion))),
      budget: BANDS.map(([band, label]) => ({ label, n: rows.filter((r) => r.budget_band === band).length })).filter((x) => x.n),
      day: WEEK.map((label, i) => ({ label, n: rows.filter((r) => r.weekday === (i + 1) % 7).length })),
      people: GROUP.map(([label, is]) => ({ label, n: rows.filter((r) => is(r.party_size ?? 0)).length })),
      town: tally(rows.map(town)).slice(0, 7),
    },
  };
}
