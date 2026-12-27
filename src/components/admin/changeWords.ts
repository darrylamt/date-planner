/**
 * What somebody changed, in words. The team's log (0095) and the planners'
 * (0076) both keep the database's own names and values: "price_ghs [85, 90]".
 * A plain file, because it is server pages that turn them into this.
 */
export interface ChangeLine {
  label: string;
  before: string | null;
  after: string | null;
}

/** One thing somebody did, however many rows it touched. */
export interface Change {
  id: string;
  at: string;
  who: string;
  what: string;
  /** Where it was done, when `what` doesn't already say. */
  about?: string | null;
  href?: string | null;
  lines: ChangeLine[];
}

const FIELD: Record<string, string> = {
  address: "Address",
  aesthetics: "Looks, out of 5",
  area_id: "Area",
  audience: "Who can come",
  booking_url: "Ticket link",
  category: "Kind",
  contact_phone: "Phone",
  cost_ghs: "Entry",
  cuisines: "Cuisines",
  description: "Description",
  dish_role: "Course",
  dish_tags: "Labels",
  dish_type: "Kind of dish",
  drink_kind: "Kind of drink",
  event_date: "Date",
  gallery_urls: "Photos",
  google_maps_url: "Maps link",
  image_url: "Picture",
  is_active: "Shown",
  is_alcoholic: "Has alcohol",
  logo_url: "Logo",
  meal_time: "When",
  name: "Name",
  notes: "What's in it",
  price_ghs: "Price",
  start_time: "Starts",
  title: "Name",
  type: "Kind",
  venue_id: "Venue",
  vibe_tags: "Vibe",
};

/** Kept for the machinery, or already said by the line itself. */
const QUIET = new Set(["id", "created_by", "external_key", "organiser_logo_url", "organiser_name", "source_url", "understood_at", "understood_hash", "updated_at"]);
const MONEY = /(^|_)(price|cost|fare)(_|$)|_ghs$/;
const PICTURES = /image|logo|gallery|photo/;

const fieldWord = (k: string) => FIELD[k] ?? k.replace(/_ghs$/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** `names` turns the ids of venues and areas into their names. */
function valueWord(field: string, v: unknown, names?: Map<string, string>): string | null {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return null;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (PICTURES.test(field)) return Array.isArray(v) ? `${v.length} picture${v.length === 1 ? "" : "s"}` : "a picture";
  if (field.endsWith("_id")) return names?.get(String(v)) ?? "one no longer listed";
  if (field === "start_time" || field === "end_time") return String(v).slice(0, 5);
  if (MONEY.test(field) && !Number.isNaN(Number(v))) return `GHS ${Number(v).toLocaleString("en-GB")}`;
  const text = (Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v)).replace(/_/g, " ");
  return text.length > 120 ? `${text.slice(0, 120).trimEnd()}…` : text;
}

/** {column: [before, after]} as lines to read, without the bookkeeping. `of` names the row when there are several. */
export function changeLines(changes: Record<string, unknown> | null, names?: Map<string, string>, of?: string): ChangeLine[] {
  const lines: ChangeLine[] = [];
  for (const [k, pair] of Object.entries(changes ?? {})) {
    if (QUIET.has(k)) continue;
    const [was, is] = Array.isArray(pair) && pair.length === 2 ? pair : [null, pair];
    const before = valueWord(k, was, names);
    const after = valueWord(k, is, names);
    if (before === null && after === null) continue;
    // One picture for another, or an old long text for a new one that starts the same.
    const same = before === after;
    lines.push({ label: of ? `${of}, ${fieldWord(k).toLowerCase()}` : fieldWord(k), before: same ? null : before, after: same ? "changed" : after });
  }
  return lines;
}
